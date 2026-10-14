// In-page checks for agent-office-doraemon.html. Open the page with ?test=1, then in the browser pane run:
//   (0,eval)(await (await fetch('tests/office-checks.js',{cache:'no-store'})).text()); await OFFICE.run()
// or from a shell: node tests/run-office-checks.mjs
// Each check feeds hook events straight into onEvent() and drives the world by hand (the render loop is held at speed 0).
(() => {
  const T = window.OFFICE = { checks: {}, ts: 1e9 };
  let n = 0;
  T.ev = (name, extra={}) => onEvent({ts: T.ts += .01, hook_event_name: name, session_id: 'test', cwd: '/proj', ...extra});
  T.prompt = text => T.ev('UserPromptSubmit', {prompt: text});
  T.dispatch = (type, desc, extra={}) => { const use = 'use' + (++n);
    T.ev('PreToolUse', {tool_name: 'Agent', tool_use_id: use, input: {subagent_type: type, description: desc, ...extra}}); return use; };
  T.start = type => { const id = 'ag' + (++n); T.ev('SubagentStart', {agent_id: id, agent_type: type}); return id; };
  T.tool = (id, type, tool, input={}) => T.ev('PreToolUse', {agent_id: id, agent_type: type, tool_name: tool, tool_use_id: 't' + (++n), input});
  T.stop = (id, type) => T.ev('SubagentStop', {agent_id: id, agent_type: type});
  T.advance = async sec => { for(let i = 0; i < sec / .05; i++){ stepWorld(.05, .05); if(i % 10 === 0) await new Promise(r => setTimeout(r)); } };
  // run until every agent has stopped moving and every effect has finished (trips through the Anywhere Door included)
  T.settle = async (max = 40) => { for(let t = 0; t < max; t += .5){ if(agents.every(a => !a.act && !a.plan.length && !a.merging) && !fxs.length) return; await T.advance(.5); } };
  T.reset = async () => { speed = 0; paused = false; goLive(); if(typeof GAG_LAST !== 'undefined') for(const k in GAG_LAST) delete GAG_LAST[k]; await T.settle(); };
  T.eq = (a, b, msg) => { if(a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
  T.ok = (v, msg) => { if(!v) throw new Error(msg); };
  T.run = async only => { const out = [];
    for(const [k, fn] of Object.entries(T.checks)){ if(only && !k.startsWith(only)) continue;
      try{ await T.reset(); await fn(T); out.push('PASS ' + k); }catch(e){ out.push('FAIL ' + k + ' — ' + e.message); } }
    speed = 1; return out.join('\n'); };

  T.checks['baseline: one general works in the lab, rests, leaves nothing behind'] = async T => {
    const base = scene.children.length;
    T.prompt('งานทดสอบ'); T.dispatch('general-purpose', 'แก้ไฟล์'); const id = T.start('general-purpose');
    T.tool(id, 'general-purpose', 'Edit', {file_path: '/proj/a.ts'}); await T.advance(10);
    T.eq(byName('general').liveDept, 'eng', 'general works in the gadget lab');
    T.stop(id, 'general-purpose'); T.ev('Stop'); await T.settle();
    T.eq(LIVE.busy.general, false, 'general is free again');
    T.eq(agents.length, 6, 'six agents');
    T.eq(scene.children.length, base, 'nothing left in the scene');
  };
  // Review Focus 5
  T.checks['jobs: a background launch result before SubagentStart drops the pairing'] = async T => {
    T.prompt('พื้นหลัง'); const u = T.dispatch('general-purpose', 'งานพื้นหลัง');
    T.ev('PostToolUse', {tool_name: 'Agent', tool_use_id: u});
    T.eq(byName('general').jobs.size, 0, 'the job ended'); T.eq(LIVE.pending.length, 0, 'nothing left to pair');
    T.start('general-purpose'); T.eq(Object.keys(LIVE.bound).length, 0, 'a late start binds to nobody');
  };
  const gen = 'general-purpose';
  T.checks['clones: three generals get Nobita, ② and ③ at their own desks'] = async T => {
    const base = scene.children.length;
    T.prompt('สามงาน'); const ids = [1, 2, 3].map(i => { T.dispatch(gen, 'งาน ' + i); return T.start(gen); });
    ids.forEach(id => T.tool(id, gen, 'Edit', {file_path: '/proj/x.ts'}));
    T.eq(agents.length, 8, 'two clones joined'); T.ok(byName('general②') && byName('general③'), 'clones are named ② and ③');
    T.eq(!!LIVE.busy.Explore, false, 'nobody borrowed');
    T.ok($('team').textContent.includes('หุ่นก๊อปปี้'), 'clones listed in the team panel');
    await T.advance(12);
    const spots = ['general', 'general②', 'general③'].map(n => byName(n).liveSt);
    T.eq(new Set(spots).size, 3, 'each body has its own desk'); T.ok(spots.every(s => s.room === 'eng'), 'all in the gadget lab');
    ids.forEach(id => T.stop(id, gen)); T.ev('Stop'); await T.settle();
    T.eq(agents.length, 6, 'clones merged back'); T.eq(scene.children.length, base, 'nothing left behind');
  };
  T.checks['clones: eight generals cap at three bodies, ③ shows ×6'] = async T => {
    T.prompt('แปดงาน'); const ids = [...Array(8)].map((_, i) => { T.dispatch(gen, 'งาน ' + i); return T.start(gen); });
    T.eq(agents.length, 8, 'still only two clones'); const c3 = byName('general③');
    T.eq(c3.jobs.size, 6, '③ holds the overflow'); T.ok(c3.badgeText.includes('×6'), 'badge shows ×6');
    T.stop(ids[7], gen); T.ok(c3.badgeText.includes('×5'), 'counter goes down');
    ids.slice(0, 7).forEach(id => T.stop(id, gen)); await T.settle(); T.eq(agents.length, 6, 'all merged');
  };
  T.checks['clones: two explorers clone Dekisugi, the general stays himself'] = async T => {
    T.prompt('ค้นสองทาง'); T.dispatch('Explore', 'ค้น A'); T.start('Explore'); T.dispatch('Explore', 'ค้น B'); T.start('Explore');
    T.dispatch(gen, 'แก้'); T.start(gen);
    T.ok(byName('Explore②'), 'Explore② exists'); T.eq(agents.length, 7, 'one clone only'); T.eq(LIVE.busy.general, true, 'Nobita took the general job');
  };
  T.checks['clones: a clone walking home takes the next job'] = async T => {
    T.prompt('ต่องาน'); T.dispatch(gen, 'งาน 1'); T.start(gen); T.dispatch(gen, 'งาน 2'); const b = T.start(gen);
    await T.advance(8); T.stop(b, gen); await T.advance(1);
    T.dispatch(gen, 'งาน 3'); T.start(gen);
    T.eq(agents.length, 7, 'reused ② instead of making a new clone'); await T.advance(10);
    T.ok(byName('general②') && byName('general②').jobs.size === 1, '② is working again');
  };
  T.checks['clones: a new prompt removes clones at once'] = async T => {
    T.prompt('งาน'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); T.start(gen);
    T.prompt('งานใหม่'); T.eq(agents.length, 6, 'clones gone immediately');
  };
  // Review Focus 1
  T.checks['clones: three reviewers in a two-desk room stand apart'] = async T => {
    const t = 'code-reviewer';
    T.prompt('ตรวจ'); [1, 2, 3].forEach(i => { T.dispatch(t, 'ตรวจ ' + i); T.start(t); });
    await T.advance(14); const P = ['reviewer', 'reviewer②', 'reviewer③'].map(n => byName(n).g.position);
    T.ok(P[0].distanceTo(P[1]) > .5 && P[0].distanceTo(P[2]) > .5 && P[1].distanceTo(P[2]) > .5, 'no two bodies overlap');
  };
  // Review Focus 2
  T.checks['clones: events from an unseen subagent move the real character, never clone'] = async T => {
    T.prompt('ผี'); T.dispatch(gen, 'งานจริง'); T.start(gen);
    T.tool('ghost', gen, 'Edit', {file_path: '/proj/g.ts'}); T.tool('ghost2', gen, 'Read', {file_path: '/proj/h.ts'});
    T.eq(agents.length, 6, 'no clone for unseen subagents');
  };
  // Review Focus 3
  T.checks['clones: a selected clone that merges clears the selection'] = async T => {
    T.prompt('เลือก'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); const b = T.start(gen);
    selected = byName('general②'); renderTeam(); T.stop(b, gen); await T.settle();
    T.eq(selected, null, 'selection cleared'); T.ok(!byName('general②'), 'clone gone');
  };
  // Review Focus 4
  T.checks['clones: another session taking over removes clones'] = async T => {
    T.prompt('งาน'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); T.start(gen); T.ev('Stop');
    onEvent({ts: T.ts += .01, hook_event_name: 'PreToolUse', session_id: 'other', tool_name: 'Read', input: {file_path: '/x'}});
    T.eq(agents.length, 6, 'clones gone when the other session takes over');
  };
  T.checks['clones: the red nose sits on the front of the face'] = async T => {
    T.prompt('จมูก'); ['general-purpose', 'general-purpose', 'code-reviewer', 'code-reviewer'].forEach(t => { T.dispatch(t, 'งาน'); T.start(t); });
    await T.advance(2);
    for(const n of ['general②', 'reviewer②']){ const c = byName(n), head = c.nose.parent;
      T.ok(head && head.isBone && /head/i.test(head.name), `${n} nose rides on the head bone`);
      c.g.updateMatrixWorld(true); const nose = c.nose.getWorldPosition(new THREE.Vector3()), h = head.getWorldPosition(new THREE.Vector3());
      T.ok(nose.distanceTo(h) < .5, `${n} nose is near the head (${nose.distanceTo(h).toFixed(2)} m)`);
      T.ok(fwd(c).dot(nose.clone().sub(h)) > 0, `${n} nose is in front of the head`); }
  };
  T.checks['demo: the coder splits into three and merges back'] = async T => {
    LIVE.on = false;
    try{
      filesReset('demo-project');
      feat = {...FEATURES[0], stage: 2, pass: true, fixing: false, todo: STAGES.map(s => ({label: s.label, dept: s.dept, state: 'todo'}))};
      let most = 0; dispatch();
      for(let t = 0; t < 60 && feat.stage === 2; t += .5){ await T.advance(.5); most = Math.max(most, agents.length); }
      T.eq(most, 8, 'three bodies at once'); T.eq(feat.stage, 3, 'coding stage finished');
      await T.advance(6); T.eq(agents.length, 6, 'copies went back into the pocket');
    } finally { LIVE.on = true; }
  };
  const logCount = s => [...$('log').children].filter(li => li.textContent.includes(s)).length;
  T.checks['panic: two failures in a row, then a 3-minute cooldown'] = async T => {
    T.prompt('build พัง'); const p0 = logCount('ตื่นตระหนก');
    const fail = () => T.ev('PostToolUseFailure', {tool_name: 'Bash', input: {command: 'npm run build'}});
    fail(); T.eq(logCount('ตื่นตระหนก'), p0, 'one failure is not a panic');
    fail(); T.eq(logCount('ตื่นตระหนก'), p0 + 1, 'the second failure in a row panics');
    await T.advance(4);
    T.ev('PostToolUse', {tool_name: 'Bash', input: {command: 'npm run build'}}); fail(); fail();
    T.eq(logCount('ตื่นตระหนก'), p0 + 1, 'cooldown holds');
    await T.advance(181); T.ev('PostToolUse', {tool_name: 'Bash'}); fail(); fail();
    T.eq(logCount('ตื่นตระหนก'), p0 + 2, 'panics again after the cooldown');
  };
  T.checks['panic: failures from different bodies do not add up'] = async T => {
    T.prompt('สองคนพัง'); const p0 = logCount('ตื่นตระหนก'); T.dispatch('general-purpose', 'แก้'); const id = T.start('general-purpose');
    T.ev('PostToolUseFailure', {tool_name: 'Bash'});
    T.ev('PostToolUseFailure', {agent_id: id, agent_type: 'general-purpose', tool_name: 'Bash'});
    T.eq(logCount('ตื่นตระหนก'), p0, 'one failure each is not a panic');
  };
  T.checks['panic: nothing is left on the floor afterwards'] = async T => {
    T.prompt('พังแล้วเก็บ'); await T.settle(); const base = scene.children.length;
    T.ev('PostToolUseFailure', {tool_name: 'Bash'}); T.ev('PostToolUseFailure', {tool_name: 'Bash'});
    T.ok(logCount('ตื่นตระหนก') > 0, 'panicked'); await T.settle(); T.eq(scene.children.length, base, 'thrown gadgets cleaned up');
  };
  T.checks['gag: a paused office plays no gags'] = async T => {
    T.prompt('หยุด'); const p0 = logCount('ตื่นตระหนก'); paused = true;
    T.ev('PostToolUseFailure', {tool_name: 'Bash'}); T.ev('PostToolUseFailure', {tool_name: 'Bash'}); paused = false;
    T.eq(logCount('ตื่นตระหนก'), p0, 'no panic while paused');
  };
  T.checks['time machine: git restore rides once, then a one-minute cooldown'] = async T => {
    T.prompt('ย้อน'); await T.advance(2); const m = byName('main'), kids = m.g.children.length;
    T.ev('PreToolUse', {tool_name: 'Bash', input: {command: 'git status'}}); await T.advance(.3);
    T.eq(m.state.g, '◆', 'git status is not a time trip');
    T.ev('PreToolUse', {tool_name: 'Bash', input: {command: 'git restore src/a.ts'}}); await T.advance(.3);
    T.eq(m.state.g, '⏪', 'badge shows the time trip'); T.ok(m.g.children.length > kids, 'the machine rides with main');
    m.g.updateMatrixWorld(true);
    for(const o of m.g.children.slice(kids)){ const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), p = m.g.position;
      T.ok(Math.hypot(c.x - p.x, c.z - p.z) < .6, `the machine is under main (${Math.hypot(c.x - p.x, c.z - p.z).toFixed(2)} m away)`); }
    await T.advance(3.5);
    T.eq(m.g.children.length, kids, 'the machine is gone'); T.eq(m.skin.holder.position.y, 0, 'main is back on the floor');
    T.ev('PreToolUse', {tool_name: 'Bash', input: {command: 'git checkout main'}}); await T.advance(.3);
    T.eq(m.state.g, '◆', 'cooldown blocks a second trip');
  };
  const bigTask = T => { T.prompt('งานใหญ่');
    return [['general-purpose'], ['general-purpose'], ['Explore'], ['Plan']].map(([t]) => { T.dispatch(t, 'งาน'); return [T.start(t), t]; }); };
  T.checks['party: four subagents end with dorayaki for the real characters'] = async T => {
    const base = scene.children.length, jobs = bigTask(T);
    await T.advance(3); jobs.forEach(([id, t]) => T.stop(id, t)); T.ev('Stop');
    T.ok(typeof PARTY !== 'undefined' && PARTY, 'party started');
    T.eq(PARTY.crew.map(p => p.name).sort().join(), 'Explore,Plan,general,main', 'real characters and main, no clones');
    await T.advance(30); T.ok(!PARTY, 'party ended on its own');
    await T.settle(); T.eq(scene.children.length, base, 'no dorayaki left');
  };
  T.checks['party: a new prompt cancels it at once'] = async T => {
    const jobs = bigTask(T); await T.advance(3); jobs.forEach(([id, t]) => T.stop(id, t)); T.ev('Stop');
    await T.advance(2); T.ok(typeof PARTY !== 'undefined' && PARTY, 'party started'); T.prompt('ด่วน');
    T.ok(!PARTY, 'cancelled'); T.eq(byName('main').liveDept, 'hq', 'main is back at work');
  };
  T.checks['party: two subagents is not a party'] = async T => {
    T.prompt('งานเล็ก'); T.dispatch('general-purpose', '1'); const a = T.start('general-purpose');
    T.dispatch('Explore', '2'); const b = T.start('Explore');
    T.stop(a, 'general-purpose'); T.stop(b, 'Explore'); T.ev('Stop'); T.ok(typeof PARTY === 'undefined' || !PARTY, 'no party');
  };
  T.checks['mirror: a worktree agent works inside the mirror and steps out'] = async T => {
    const base = scene.children.length;
    T.prompt('worktree'); T.dispatch('general-purpose', 'ทำใน worktree', {isolation: 'worktree'}); const id = T.start('general-purpose');
    await T.advance(14); const g = byName('general');
    T.ok(g.mirror && g.mirror.obj, 'a mirror stands at the desk'); T.eq(g.skin.holder.scale.x, -1, 'flipped inside the mirror');
    T.ok(g.badgeText.startsWith('🪞'), 'badge marks the mirror world');
    const mb = new THREE.Box3().setFromObject(g.mirror.obj).expandByScalar(-.05);
    const hit = (typeof FURN_OBJ === 'undefined' ? [] : FURN_OBJ).find(o => new THREE.Box3().setFromObject(o).intersectsBox(mb));
    T.ok(typeof FURN_OBJ !== 'undefined' && !hit, 'the mirror stands clear of the furniture');
    const at = g.g.position.clone(); T.tool(id, 'general-purpose', 'Read', {file_path: '/proj/b.ts'}); await T.advance(3);
    T.ok(g.g.position.distanceTo(at) < .01, 'stays in the mirror instead of walking to the library');
    T.stop(id, 'general-purpose'); await T.advance(15);
    T.ok(!g.mirror, 'out of the mirror'); T.eq(g.skin.holder.scale.x, 1, 'not flipped');
    T.ev('Stop'); await T.settle(); T.eq(scene.children.length, base, 'mirror removed');
  };
  T.checks['mirror: a reset drops the mirror at once'] = async T => {
    T.prompt('worktree'); T.dispatch('general-purpose', 'wt', {isolation: 'worktree'}); T.start('general-purpose');
    await T.advance(14); const g = byName('general'); T.ok(g.mirror, 'in the mirror'); T.prompt('ใหม่');
    T.ok(!g.mirror, 'mirror gone'); T.eq(g.skin.holder.scale.x, 1, 'not flipped');
  };
  const waiting = () => typeof WAITING !== 'undefined' && !!WAITING;
  T.checks['wait: a permission prompt rings the bell until the next tool runs'] = async T => {
    T.prompt('ขออนุญาต'); const m = byName('main'), title = document.title;
    T.ev('Notification', {notification_type: 'idle_prompt', message: 'Claude is waiting for your input'}); T.ok(!waiting(), 'an idle prompt is ignored');
    T.ev('Notification', {notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash'});
    T.ok(waiting(), 'waiting'); T.eq(m.state.short, 'รอคุณ', 'badge says waiting for you');
    T.eq(m.state.tone, 'wait', 'wait tone'); T.ok(document.title.startsWith('🔔'), 'tab title rings');
    await T.advance(2); T.ev('PostToolUse', {tool_name: 'Bash', input: {command: 'ls'}});
    T.ok(!waiting(), 'answered'); T.eq(document.title, title, 'title restored'); T.ok(m.state.short !== 'รอคุณ', 'badge restored');
  };
  T.checks['wait: a notification without a type counts if it mentions permission'] = async T => {
    T.prompt('ขออนุญาต'); T.ev('Notification', {message: 'Claude needs your permission to use Edit'});
    T.ok(waiting(), 'waiting'); T.prompt('ตอบแล้ว'); T.ok(!waiting(), 'a new prompt ends it');
  };
  T.checks['compact: PreCompact feeds memory bread, at most every 30 s'] = async T => {
    T.prompt('ยาว'); const n0 = logCount('ย่อความจำ (');
    T.ev('PreCompact', {trigger: 'auto'}); T.eq(logCount('ย่อความจำ ('), n0 + 1, 'logged');
    T.ok($('log').firstChild.textContent.includes('(auto)'), 'says auto');
    T.ev('PreCompact', {trigger: 'manual'}); T.eq(logCount('ย่อความจำ ('), n0 + 1, 'cooldown');
    await T.advance(31); T.ev('PreCompact', {trigger: 'manual'}); T.eq(logCount('ย่อความจำ ('), n0 + 2, 'again after 30 s');
    T.ok([...$('log').children].some(li => li.textContent.includes('(manual)')), 'says manual');
  };
  // final review fixes
  T.checks['fix: a merging clone never takes a new job'] = async T => {
    T.prompt('p1'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); T.start(gen); T.dispatch(gen, '3'); const c = T.start(gen);
    await T.advance(10); T.stop(c, gen);
    const c3 = byName('general③'); for(let t = 0; t < 30 && c3 && !c3.merging; t += .25) await T.advance(.25);
    T.ok(c3 && c3.merging, '③ is merging');
    T.dispatch(gen, '4'); const holder = LIVE.pending[LIVE.pending.length - 1].a; T.start(gen);
    T.ok(!holder.merging, `the job went to ${holder.name}, not a merging clone`);
    await T.advance(8); T.ok(agents.includes(holder), 'job holder still in the office');
  };
  T.checks['fix: a reset during a door trip removes the door'] = async T => {
    const base = scene.children.length, R = Math.random; Math.random = () => .9;
    try{
      T.prompt('p2'); T.dispatch(gen, '1'); T.start(gen); T.dispatch(gen, '2'); const b = T.start(gen);
      T.tool(b, gen, 'Edit', {file_path: '/proj/a.ts'}); await T.advance(15);
      T.stop(b, gen); const c = byName('general②'); let door = null;
      for(let t = 0; t < 15 && !door; t += .1){ await T.advance(.1); if(c.act && c.act.portal) door = c.act.portal.door.d; }
      T.ok(door, 'clone took the Anywhere Door');
      T.prompt('new'); await T.settle();
      T.ok(!door.parent, 'door removed with the clone'); T.eq(scene.children.length, base, 'nothing left in the scene');
    } finally { Math.random = R; }
  };
  T.checks['fix: the party plays once per task'] = async T => {
    T.prompt('p3'); const jobs = [[gen], [gen], ['Explore'], ['Plan']].map(([t]) => { T.dispatch(t, 'x'); return [T.start(t), t]; });
    await T.advance(3); jobs.forEach(([id, t]) => T.stop(id, t)); T.ev('Stop'); T.ok(PARTY, 'first party');
    await T.advance(30); T.ok(!PARTY, 'ended');
    T.ev('UserPromptSubmit', {prompt: '<task-notification>done</task-notification>'});
    T.ev('PreToolUse', {tool_name: 'Read', input: {file_path: '/proj/z'}}); T.ev('Stop');
    T.ok(!PARTY, 'no second party for the same task');
  };
  T.checks['fix: the waiting badge survives main arriving somewhere'] = async T => {
    T.prompt('p4'); await T.advance(3); const m = byName('main');
    T.ev('PreToolUse', {tool_name: 'Edit', input: {file_path: '/proj/a.ts'}});
    T.ev('Notification', {notification_type: 'permission_prompt', message: 'Claude needs your permission to use Edit'});
    await T.advance(15);
    T.ok(WAITING, 'still waiting'); T.eq(m.state.short, 'รอคุณ', 'badge still says waiting');
    T.ev('PostToolUse', {tool_name: 'Edit', input: {file_path: '/proj/a.ts'}});
    T.eq(m.state.short, 'Edit', 'after approval the badge shows what main is doing now');
  };
  T.checks['fix: a subagent that outlived its prompt goes back to rest'] = async T => {
    T.prompt('p7'); T.dispatch(gen, 'bg'); const a = T.start(gen);
    T.prompt('next question');
    T.tool(a, gen, 'Edit', {file_path: '/proj/a.ts'}); await T.advance(12);
    T.stop(a, gen); T.ev('Stop'); await T.settle();
    const g = byName('general'); T.ok(g.state.idle, `general rests after its SubagentStop (state ${g.state.short}, room ${g.room})`);
  };
})();

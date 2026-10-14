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
  T.settle = async (max = 40) => { for(let t = 0; t < max; t += .5){ if(agents.every(a => !a.act && !a.plan.length) && !fxs.length) return; await T.advance(.5); } };
  T.reset = async () => { speed = 0; paused = false; goLive(); await T.settle(); };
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
  T.checks['jobs: a busy general takes a second job instead of borrowing Dekisugi'] = async T => {
    T.prompt('สองงาน'); T.dispatch('general-purpose', 'งาน 1'); const a1 = T.start('general-purpose');
    T.dispatch('general-purpose', 'งาน 2'); const a2 = T.start('general-purpose');
    const g = byName('general');
    T.eq(g.jobs.size, 2, 'general holds two jobs'); T.eq(!!LIVE.busy.Explore, false, 'Explore is not borrowed');
    T.ok(g.badgeText.includes('×2'), 'badge shows ×2');
    await T.advance(6); T.stop(a1, 'general-purpose'); T.eq(LIVE.busy.general, true, 'still busy after one job');
    T.ok(!g.badgeText.includes('×'), 'counter gone with one job left');
    T.stop(a2, 'general-purpose'); T.eq(LIVE.busy.general, false, 'free after both');
    T.eq(feat.todo.filter(x => x.key && x.key.startsWith('sub:') && x.state === 'done').length, 2, 'both steps done');
  };
  // Review Focus 5
  T.checks['jobs: a background launch result before SubagentStart drops the pairing'] = async T => {
    T.prompt('พื้นหลัง'); const u = T.dispatch('general-purpose', 'งานพื้นหลัง');
    T.ev('PostToolUse', {tool_name: 'Agent', tool_use_id: u});
    T.eq(byName('general').jobs.size, 0, 'the job ended'); T.eq(LIVE.pending.length, 0, 'nothing left to pair');
    T.start('general-purpose'); T.eq(Object.keys(LIVE.bound).length, 0, 'a late start binds to nobody');
  };
})();

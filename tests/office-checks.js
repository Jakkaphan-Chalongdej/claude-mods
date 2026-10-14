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
})();

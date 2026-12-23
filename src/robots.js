// robots.txt 규칙으로 이 주소를 열어도 되는지 본다 (RFC 9309: 내 이름 묶음이 있으면 그것만, 없으면 *. 가장 긴 규칙이 이기고 같으면 허용).
export function allowed(text, agent, path) {
  const groups = [];
  let open = false;
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      open = true;
      groups.at(-1).agents.push(m[2].toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      open = false;
      if (groups.length && m[2]) groups.at(-1).rules.push({ allow: key === 'allow', path: m[2] });
    }
  }
  const mine = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const hit = rules.filter((r) => matches(r.path, path)).sort((a, b) => b.path.length - a.path.length || b.allow - a.allow)[0];
  return !hit || hit.allow;
}

function matches(rule, path) {
  const body = rule.replace(/\$$/, '').split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${rule.endsWith('$') ? '$' : ''}`).test(path);
}

// A simulated Google login for checks on screen: an init script for Chrome that stands in for Google Drive.
// Usage (chrome-devtools MCP): navigate_page with initScript = the text of this file, on every full page load (the site CSP
// blocks eval, so the script cannot be kept in the page and run from there); inside the site, move with the menu links.
// Data: the Drive files are kept in localStorage 'fakeDrive'. To have an account, open /data-import and import a save
// (a full save of FFBE Offline, or the files of the old site), then use the pages as a logged-in user.
// It also answers the token renewal of the auth Worker (/auth/refresh): set googleDriveToken expired to test it;
// window.__driveCalls lists the Drive calls of the page. Not covered: the Google popup and the Worker session.
// At the end remove googleDriveSession, googleDriveToken and fakeDrive from localStorage: the profile is then logged out.
// Used on 2026-12-10 for the logged-in checks of the types work (see .claude/ROADMAP.md).
(() => {
  localStorage.setItem('googleDriveSession', 'fake-session');
  if (!localStorage.getItem('googleDriveToken'))
    localStorage.setItem('googleDriveToken', JSON.stringify({ accessToken: 'fake', expiresAt: Date.now() + 3600e3 }));
  const load = () => JSON.parse(localStorage.getItem('fakeDrive') || '{}');
  const save = (d) => localStorage.setItem('fakeDrive', JSON.stringify(d));
  const real = window.fetch.bind(window);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  window.__driveCalls = [];
  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init.method || 'GET').toUpperCase();
    if (url.includes('/auth/refresh')) {
      window.__driveCalls.push('refresh');
      return json({ accessToken: 'fake-renewed', expiresIn: 3600 });
    }
    if (!url.startsWith('https://www.googleapis.com/')) return real(input, init);
    window.__driveCalls.push(method + ' ' + url.replace('https://www.googleapis.com', ''));
    const d = load();
    // the list of the files (not the uploads, whose path also holds /drive/v3/files?)
    if (url.startsWith('https://www.googleapis.com/drive/v3/files?')) {
      return json({ files: Object.entries(d).map(([id, f]) => ({ id, name: f.name })) });
    }
    let m = url.match(/\/drive\/v3\/files\/([^?]+)\?alt=media/);
    if (m) return d[m[1]] ? new Response(d[m[1]].content) : json({}, 404);
    m = url.match(/\/upload\/drive\/v3\/files\/([^?]+)\?uploadType=media/);
    if (m && method === 'PATCH') {
      d[m[1]].content = init.body;
      save(d);
      return json({ id: m[1] });
    }
    if (url.includes('uploadType=multipart')) {
      const boundary = init.headers['Content-Type'].split('boundary=')[1];
      const parts = init.body
        .split('--' + boundary)
        .slice(1, 3)
        .map((p) => p.slice(p.indexOf('\r\n\r\n') + 4, -2));
      const meta = JSON.parse(parts[0]);
      const id = 'f' + Object.keys(d).length + '_' + meta.name;
      d[id] = { name: meta.name, content: parts[1] };
      save(d);
      return json({ id, name: meta.name });
    }
    return json({ error: 'fake drive: not handled' }, 500);
  };
})();

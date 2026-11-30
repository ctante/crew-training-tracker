export function maintenanceEnabled() {
  return process.env.MAINTENANCE_MODE === "1";
}

export function maintenancePage() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Down For A Quick Update · Individual Training System (ITS)</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 32px 16px;
        color: #241816;
        font-family: "Segoe UI", sans-serif;
        background:
          radial-gradient(900px 420px at 0% -10%, rgb(243 200 75 / 28%), transparent 55%),
          radial-gradient(700px 380px at 100% 0%, rgb(180 35 24 / 10%), transparent 50%),
          #f3ecdf;
      }
      main {
        width: 100%;
        max-width: 32rem;
        border: 1px solid #e3d3bc;
        border-radius: 24px;
        background: #fffaf3;
        padding: 32px 28px;
        box-shadow: 0 24px 60px rgb(36 24 22 / 12%);
      }
      p.kicker {
        margin: 0;
        color: #b42318;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.18em;
        text-transform: uppercase;
      }
      h1 {
        margin: 12px 0 0;
        font-family: Georgia, "Times New Roman", serif;
        font-size: 40px;
        font-weight: 560;
        line-height: 1.1;
      }
      p.message {
        margin: 16px 0 0;
        font-size: 16px;
        line-height: 1.5;
      }
    </style>
  </head>
  <body>
    <main>
      <p class="kicker">Individual Training System (ITS)</p>
      <h1>Down For A Quick Update</h1>
      <p class="message">ITS is down for a quick update. Please check back in a few minutes.</p>
    </main>
  </body>
</html>`;
}

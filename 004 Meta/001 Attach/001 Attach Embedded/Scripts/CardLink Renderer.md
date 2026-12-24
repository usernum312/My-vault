---
icon: lucide-id-card
---
```dataviewjs
(() => {
  const styleId = "auto-card-link-styles";
  if (!document.getElementById(styleId)) {
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      .auto-card-link-container {
        position: relative;
        overflow: hidden;
        margin: var(--p-spacing) 0;
      }
      .auto-card-link-card {
        display: flex;
        flex-direction: row-reverse;
        height: 8em;
        text-decoration: none;
        color: var(--link-external-color);
        background: var(--background-primary-alt);
        border: solid var(--border-width) var(--divider-color);
        border-radius: var(--radius-s);
      }
      .auto-card-link-card:hover {
        background: var(--background-modifier-hover);
      }
      .auto-card-link-main {
        flex: 1;
        padding: 0.5em 0.6em;
        overflow: hidden;
      }
      .auto-card-link-title {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .auto-card-link-description {
        font-size: var(--font-smallest);
        color: var(--text-muted);
        line-height: 1.4em;
        max-height: 4.2em;
        overflow: hidden;
      }
      .auto-card-link-host {
        display: flex;
        align-items: center;
        font-size: var(--font-smallest);
      }
      .auto-card-link-favicon {
        width: 16px;
        margin-right: 0.5em;
      }
      .auto-card-link-thumbnail {
        height: 100%;
        object-fit: cover;
        max-width: 50% !important;
      }
    `;
    document.head.appendChild(style);
  }

  window.renderCardLink = (data, dvInstance = dv) => {
    const { url, title, host, favicon = "", image = "", description = "" } = data;
    const wrap = dvInstance.el("div", "");
    wrap.innerHTML = `
      <div class="auto-card-link-container">
        <a class="auto-card-link-card" href="${url}">
          <div class="auto-card-link-main">
            <div class="auto-card-link-title">${title}</div>
            <div class="auto-card-link-description">${description}</div>
            <div class="auto-card-link-host">
              ${favicon ? `<img class="auto-card-link-favicon" src="${favicon}">` : ""}
              <span>${host}</span>
            </div>
          </div>
          ${image ? `<img class="auto-card-link-thumbnail" src="${image}">` : ""}
        </a>
      </div>
    `;
  };
  window.dv = dv;
})();
```
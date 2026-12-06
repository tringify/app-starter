// Runs inside the Tringify admin. App Bridge gives the page a short-lived
// session token; the Worker checks it with the Store API before answering.
const bridge = TringifyBridge.init();

// Follow the admin's light or dark theme and language. The admin opens this
// page with tringify_theme and tringify_locale for the first paint, then
// sends theme:change and locale:change as the merchant switches.
const launch = new URLSearchParams(location.search);
if (launch.get("tringify_theme")) document.documentElement.dataset.theme = launch.get("tringify_theme");
if (launch.get("tringify_locale")) document.documentElement.lang = launch.get("tringify_locale");
bridge.on("theme:change", ({ theme }) => { document.documentElement.dataset.theme = theme; });
bridge.on("locale:change", ({ locale }) => { document.documentElement.lang = locale; });

async function api(path) {
  for (let attempt = 0; ; attempt++) {
    // Ask only for the scopes this page needs; each must be in your app's
    // store_scopes.
    const session = await bridge.getSessionToken({ scopes: ["read_products"] });
    const response = await fetch(path, { headers: { authorization: `Bearer ${session.token}` } });
    // Rate limited: wait as long as Retry-After says, a few times at most.
    if (response.status === 429 && attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(1, Number(response.headers.get("retry-after")) || 2) * 1000));
      continue;
    }
    return read(response);
  }
}

async function read(response) {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? `HTTP ${response.status}`);
  return body;
}

async function start() {
  await bridge.ready();
  const context = await bridge.getContext();
  document.documentElement.dataset.theme = context.theme;
  document.documentElement.lang = context.locale;
  try {
    const { store, products } = await api("/api/overview");
    document.getElementById("store").textContent = `${store.domain} · ${store.currency}`;
    const list = document.getElementById("products");
    for (const product of products) {
      const item = document.createElement("div");
      item.className = "tb-rowlist-item";
      const title = document.createElement("span");
      title.className = "tb-rowlist-primary";
      title.textContent = product.title;
      item.append(title);
      list.append(item);
    }
    list.hidden = products.length === 0;
    document.getElementById("no-products").hidden = products.length > 0;
  } catch (error) {
    document.getElementById("store").textContent = "";
    bridge.toast(error.message, "error");
  }
}

start();

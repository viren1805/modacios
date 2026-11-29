(function () {
  const isLocalServer = window.location.port === "4173";
  const supabaseConfig = window.ModaciosSupabaseConfig;
  const supabaseClient =
    window.supabase &&
    typeof window.supabase.createClient === "function" &&
    supabaseConfig &&
    supabaseConfig.projectUrl &&
    supabaseConfig.publishableKey
      ? window.supabase.createClient(
          supabaseConfig.projectUrl,
          supabaseConfig.publishableKey.trim(),
          {
            auth: {
              flowType: "pkce",
              detectSessionInUrl: true,
              persistSession: true,
            },
          },
        )
      : null;

  function isProduct(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      typeof value.id === "string" &&
      value.id.length > 0 &&
      typeof value.name === "string" &&
      value.name.trim().length > 0 &&
      typeof value.material === "string" &&
      value.material.trim().length > 0 &&
      typeof value.price === "number" &&
      Number.isFinite(value.price) &&
      value.price > 0 &&
      typeof value.color === "string" &&
      /^#[0-9a-f]{6}$/i.test(value.color) &&
      typeof value.imageUrl === "string" &&
      (value.description === undefined || typeof value.description === "string") &&
      (value.about === undefined || typeof value.about === "string")
    );
  }

  function normalizeProduct(product) {
    return {
      ...product,
      description: typeof product.description === "string" ? product.description : "",
      about: typeof product.about === "string" ? product.about : "",
    };
  }

  async function request(url, options) {
    if (window.location.protocol === "file:") {
      throw new Error(
        "This page was opened as a local file. Open it through the local server or your Netlify site.",
      );
    }

    let response;
    try {
      const requestOptions = Object.assign(
        { credentials: "same-origin" },
        options || {},
      );
      if (supabaseClient) {
        const { data, error } = await supabaseClient.auth.getSession();
        if (error) {
          throw error;
        }
        if (data.session) {
          requestOptions.headers = Object.assign(
            {},
            requestOptions.headers || {},
            { Authorization: "Bearer " + data.session.access_token },
          );
        }
      }
      response = await window.fetch(
        url,
        requestOptions,
      );
    } catch (error) {
      throw new Error(
        isLocalServer
          ? "Could not connect to the product server. Start it with npm start and reload this page."
          : "Could not connect to the product API. Check the Netlify function and Supabase configuration.",
        { cause: error },
      );
    }

    const result = await response.json();

    if (!response.ok) {
      const requestError = new Error(
        result && typeof result.error === "string"
          ? result.error
          : "The product server returned an error.",
      );
      requestError.status = response.status;
      throw requestError;
    }

    return result;
  }

  async function getAdminSession() {
    if (!isLocalServer && !supabaseClient) {
      throw new Error(
        "Supabase sign-in is unavailable. Check the Supabase scripts and public configuration in admin.html.",
      );
    }
    const session = await request("/api/admin/session", { cache: "no-store" });
    if (
      !session ||
      typeof session.configured !== "boolean" ||
      typeof session.authenticated !== "boolean"
    ) {
      throw new Error("The admin session response has an invalid format.");
    }
    return session;
  }

  async function login(email, password) {
    if (isLocalServer) {
      return request("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: password }),
      });
    }
    if (!supabaseClient) {
      throw new Error("Supabase sign-in is not configured on this page.");
    }
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: email,
      password: password,
    });
    if (error) {
      throw error;
    }
    const session = await getAdminSession();
    if (!session.authenticated) {
      throw new Error("This account is not authorized to manage products.");
    }
  }

  function logout() {
    if (isLocalServer) {
      return request("/api/admin/logout", { method: "POST" });
    }
    if (!supabaseClient) {
      throw new Error("Supabase sign-in is not configured on this page.");
    }
    return supabaseClient.auth.signOut().then(function ({ error }) {
      if (error) {
        throw error;
      }
    });
  }

  async function getAll() {
    const products = await request("/api/products");
    if (!Array.isArray(products) || !products.every(isProduct)) {
      throw new Error("The shared product data has an invalid format.");
    }
    return products.map(normalizeProduct);
  }

  async function save(product) {
    product = normalizeProduct(product);
    if (!isProduct(product)) {
      throw new Error("Complete all product fields with valid values.");
    }

    await request("/api/products/" + encodeURIComponent(product.id), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(product),
    });
  }

  async function remove(id) {
    if (typeof id !== "string" || id.length === 0) {
      throw new Error("A valid product ID is required.");
    }
    await request("/api/products/" + encodeURIComponent(id), {
      method: "DELETE",
    });
  }

  function subscribe(onChange) {
    if (!window.location.protocol.startsWith("http")) {
      return null;
    }

    if (isLocalServer && typeof window.EventSource === "function") {
      const events = new window.EventSource("/api/events");
      events.addEventListener("products-updated", onChange);
      events.addEventListener("error", function () {
        console.error("The live product update connection was interrupted.");
      });
      return events;
    }

    return window.setInterval(onChange, 15000);
  }

  window.ModaciosProducts = {
    getAdminSession: getAdminSession,
    login: login,
    logout: logout,
    getAll: getAll,
    save: save,
    remove: remove,
    subscribe: subscribe,
  };
})();

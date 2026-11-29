(function () {
  const form = document.getElementById("product-form");
  const productList = document.getElementById("product-list");
  const productCount = document.getElementById("product-count");
  const emptyState = document.getElementById("empty-state");
  const statusMessage = document.getElementById("admin-status");
  const formHeading = document.getElementById("form-heading");
  const formEyebrow = document.getElementById("form-eyebrow");
  const saveButton = document.getElementById("save-button");
  const cancelButton = document.getElementById("cancel-button");
  const adminMain = document.querySelector(".admin-main");
  const authPanel = document.getElementById("admin-auth");
  const authStatus = document.getElementById("auth-status");
  const loginForm = document.getElementById("admin-login-form");
  const loginEmail = document.getElementById("admin-email");
  const loginEmailLabel = document.getElementById("admin-email-label");
  const loginPasswordLabel = document.getElementById("admin-password-label");
  const loginPassword = document.getElementById("admin-password");
  const loginButton = document.getElementById("login-button");
  const logoutButton = document.getElementById("logout-button");
  const isLocalServer = window.location.port === "4173";
  let editingProductId = null;
  let productUpdates = null;

  if (isLocalServer) {
    loginEmail.hidden = true;
    loginEmail.required = false;
    loginEmailLabel.hidden = true;
    loginPasswordLabel.textContent = "Admin password";
  }

  function showStatus(message, isError) {
    statusMessage.textContent = message;
    statusMessage.classList.toggle("is-error", Boolean(isError));
  }

  function showAuthStatus(message, isError) {
    authStatus.textContent = message;
    authStatus.classList.toggle("is-error", Boolean(isError));
  }

  function stopProductUpdates() {
    if (!productUpdates) {
      return;
    }
    if (typeof productUpdates.close === "function") {
      productUpdates.close();
    } else {
      window.clearInterval(productUpdates);
    }
    productUpdates = null;
  }

  function showSignIn(message, isError, isConfigured) {
    stopProductUpdates();
    adminMain.classList.remove("is-authenticated");
    authPanel.hidden = false;
    loginForm.hidden = isConfigured === false;
    logoutButton.hidden = true;
    loginPassword.value = "";
    showAuthStatus(message, isError);
  }

  async function enterAdmin() {
    authPanel.hidden = true;
    adminMain.classList.add("is-authenticated");
    logoutButton.hidden = false;
    if (!productUpdates) {
      productUpdates = window.ModaciosProducts.subscribe(renderProducts);
    }
    await renderProducts();
  }

  async function checkAdminSession() {
    try {
      const session = await window.ModaciosProducts.getAdminSession();
      if (!session.configured) {
        showSignIn(
          "Admin changes are disabled. Configure ADMIN_PASSWORD with at least 16 bytes, then restart the server.",
          true,
          false,
        );
        return;
      }
      if (session.authenticated) {
        await enterAdmin();
      } else {
        showSignIn(
          isLocalServer
            ? "Enter the admin password to manage products."
            : "Sign in with an authorized Supabase account to manage products.",
          false,
          true,
        );
      }
    } catch (error) {
      console.error("Could not check admin access.", error);
      showSignIn(error.message, true, true);
    }
  }

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    loginButton.disabled = true;
    showAuthStatus("Signing in...", false);
    try {
      await window.ModaciosProducts.login(loginEmail.value.trim(), loginPassword.value);
      loginPassword.value = "";
      await enterAdmin();
    } catch (error) {
      console.error("Could not sign in to admin.", error);
      showAuthStatus(error.message, true);
    } finally {
      loginButton.disabled = false;
    }
  });

  logoutButton.addEventListener("click", async function () {
    logoutButton.disabled = true;
    try {
      await window.ModaciosProducts.logout();
      showSignIn("Signed out.", false, true);
    } catch (error) {
      console.error("Could not sign out of admin.", error);
      showStatus(error.message, true);
    } finally {
      logoutButton.disabled = false;
    }
  });

  function createCell(text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    return cell;
  }

  function createActionButton(label, className, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  function createProductRow(product) {
    const row = document.createElement("tr");
    const productCell = document.createElement("td");
    const name = document.createElement("strong");
    const material = document.createElement("span");
    const actionsCell = document.createElement("td");
    const actions = document.createElement("div");

    name.textContent = product.name;
    material.className = "product-material";
    material.textContent = product.material;
    productCell.append(name, material);
    actions.className = "row-actions";
    actions.append(
      createActionButton("Edit", "text-button", function () {
        startEditing(product);
      }),
      createActionButton("Delete", "text-button delete-button", function () {
        deleteProduct(product);
      }),
    );
    actionsCell.append(actions);
    row.append(
      productCell,
      createCell(
        new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        }).format(product.price),
      ),
      actionsCell,
    );

    return row;
  }

  async function renderProducts() {
    try {
      const products = await window.ModaciosProducts.getAll();
      productList.replaceChildren();
      products.forEach(function (product) {
        productList.append(createProductRow(product));
      });
      productCount.textContent = String(products.length);
      emptyState.hidden = products.length > 0;
      return true;
    } catch (error) {
      console.error("Could not load admin products.", error);
      showStatus(error.message, true);
      return false;
    }
  }

  function startEditing(product) {
    editingProductId = product.id;
    form.elements.name.value = product.name;
    form.elements.material.value = product.material;
    form.elements.description.value = product.description;
    form.elements.about.value = product.about;
    form.elements.price.value = String(product.price);
    form.elements.color.value = product.color;
    form.elements.imageUrl.value = product.imageUrl;
    formHeading.textContent = "Edit a piece";
    formEyebrow.textContent = "UPDATE COLLECTION";
    saveButton.textContent = "Save changes";
    cancelButton.hidden = false;
    form.elements.name.focus();
  }

  function resetForm() {
    editingProductId = null;
    form.reset();
    form.elements.color.value = "#c6b487";
    formHeading.textContent = "Add a piece";
    formEyebrow.textContent = "COLLECTION DETAILS";
    saveButton.textContent = "Add product";
    cancelButton.hidden = true;
  }

  async function deleteProduct(product) {
    const confirmed = window.confirm(
      "Remove " + product.name + " from the collection?",
    );
    if (!confirmed) {
      return;
    }

    try {
      await window.ModaciosProducts.remove(product.id);
      if (editingProductId === product.id) {
        resetForm();
      }
      if (await renderProducts()) {
        showStatus(product.name + " was removed from the collection.", false);
      }
    } catch (error) {
      console.error("Could not remove product.", error);
      if (error.status === 401) {
        showSignIn("Your admin session expired. Sign in again.", true, true);
      } else {
        showStatus(error.message, true);
      }
    }
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();

    const price = Number(form.elements.price.value);
    const imageUrl = form.elements.imageUrl.value.trim();
    const product = {
      id:
        editingProductId ||
        (window.crypto && window.crypto.randomUUID
          ? window.crypto.randomUUID()
          : "product-" + Date.now() + "-" + Math.random().toString(16).slice(2)),
      name: form.elements.name.value.trim(),
      material: form.elements.material.value.trim(),
      description: form.elements.description.value.trim(),
      about: form.elements.about.value.trim(),
      price: price,
      color: form.elements.color.value,
      imageUrl: imageUrl,
    };

    if (!Number.isFinite(price) || price <= 0) {
      showStatus("Enter a price greater than zero.", true);
      form.elements.price.focus();
      return;
    }

    if (imageUrl) {
      try {
        const parsedImageUrl = new URL(imageUrl, window.location.href);
        if (!["http:", "https:"].includes(parsedImageUrl.protocol)) {
          throw new Error("Image URL must use HTTP or HTTPS.");
        }
      } catch {
        showStatus("Enter a valid HTTP or HTTPS image URL.", true);
        form.elements.imageUrl.focus();
        return;
      }
    }

    try {
      await window.ModaciosProducts.save(product);
      const status = editingProductId
        ? "Product changes saved."
        : "Product added to the collection.";
      resetForm();
      if (await renderProducts()) {
        showStatus(status, false);
      }
    } catch (error) {
      console.error("Could not save product.", error);
      if (error.status === 401) {
        showSignIn("Your admin session expired. Sign in again.", true, true);
      } else {
        showStatus(error.message, true);
      }
    }
  });

  cancelButton.addEventListener("click", resetForm);
  window.addEventListener("focus", function () {
    if (adminMain.classList.contains("is-authenticated")) {
      renderProducts();
    }
  });
  checkAdminSession();
})();

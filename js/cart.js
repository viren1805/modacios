(function () {
  const storageKey = "modacios_cart_v1";
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  let items = [];
  let storageAvailable = true;
  let statusMessage = "";
  let previousFocus = null;
  const subscribers = [];

  const toggle = document.createElement("button");
  toggle.className = "cart-toggle";
  toggle.type = "button";
  toggle.setAttribute("aria-haspopup", "dialog");
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", "cart-drawer");

  const toggleLabel = document.createElement("span");
  toggleLabel.className = "cart-toggle-label";
  toggleLabel.textContent = "CART";
  const count = document.createElement("span");
  count.className = "cart-count";
  toggle.append(toggleLabel, count);

  const overlay = document.createElement("div");
  overlay.className = "cart-overlay";
  overlay.hidden = true;

  const backdrop = document.createElement("button");
  backdrop.className = "cart-backdrop";
  backdrop.type = "button";
  backdrop.setAttribute("aria-label", "Close cart");

  const drawer = document.createElement("aside");
  drawer.className = "cart-drawer";
  drawer.id = "cart-drawer";
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  drawer.setAttribute("aria-labelledby", "cart-heading");
  drawer.tabIndex = -1;

  const header = document.createElement("div");
  header.className = "cart-header";
  const heading = document.createElement("h2");
  heading.className = "cart-heading";
  heading.id = "cart-heading";
  heading.textContent = "YOUR CART";

  const closeButton = document.createElement("button");
  closeButton.className = "cart-close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close cart");
  closeButton.textContent = "×";
  header.append(heading, closeButton);

  const cartItems = document.createElement("div");
  cartItems.className = "cart-items";

  const status = document.createElement("p");
  status.className = "cart-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const footer = document.createElement("div");
  footer.className = "cart-footer";
  const subtotalRow = document.createElement("div");
  subtotalRow.className = "cart-subtotal";
  const subtotalLabel = document.createElement("span");
  subtotalLabel.textContent = "Subtotal";
  const subtotal = document.createElement("strong");
  subtotalRow.append(subtotalLabel, subtotal);

  const checkoutLink = document.createElement("a");
  checkoutLink.className = "cart-checkout";
  checkoutLink.href = "checkout.html";
  checkoutLink.textContent = "CONTINUE TO CHECKOUT";

  const note = document.createElement("p");
  note.className = "cart-note";
  note.textContent = "Checkout preview only. No order or payment is submitted.";
  footer.append(subtotalRow, checkoutLink, note);

  drawer.append(header, cartItems, status, footer);
  overlay.append(backdrop, drawer);
  document.body.append(toggle, overlay);

  function isCartItem(item) {
    return (
      item !== null &&
      typeof item === "object" &&
      !Array.isArray(item) &&
      typeof item.id === "string" &&
      item.id.length > 0 &&
      typeof item.name === "string" &&
      item.name.trim().length > 0 &&
      typeof item.material === "string" &&
      typeof item.price === "number" &&
      Number.isFinite(item.price) &&
      item.price > 0 &&
      typeof item.imageUrl === "string" &&
      Number.isSafeInteger(item.quantity) &&
      item.quantity > 0
    );
  }

  function loadCart() {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === null) {
        return [];
      }

      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || !parsed.every(isCartItem)) {
        throw new Error("Saved cart data has an invalid format.");
      }
      return parsed;
    } catch (error) {
      console.error("Could not load the saved cart.", error);
      storageAvailable = false;
      statusMessage =
        "The saved cart could not be read. Cart changes are disabled to protect its contents.";
      return [];
    }
  }

  function announce(message) {
    statusMessage = message;
    status.textContent = message;
  }

  function createActionButton(label, action, productId, className, ariaLabel) {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.textContent = label;
    button.dataset.cartAction = action;
    button.dataset.productId = productId;
    button.setAttribute("aria-label", ariaLabel);
    button.disabled = !storageAvailable;
    return button;
  }

  function renderCart() {
    const quantity = items.reduce(function (total, item) {
      return total + item.quantity;
    }, 0);
    count.textContent = quantity > 99 ? "99+" : String(quantity);
    toggle.setAttribute(
      "aria-label",
      "Open cart, " + quantity + (quantity === 1 ? " item" : " items"),
    );

    cartItems.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "cart-empty";
      empty.textContent = "Your cart is empty.";
      cartItems.append(empty);
    } else {
      items.forEach(function (item) {
        const row = document.createElement("article");
        row.className = "cart-item";

        const art = document.createElement("div");
        art.className = "cart-item-art";
        if (item.imageUrl) {
          const image = document.createElement("img");
          image.className = "cart-item-image";
          image.src = item.imageUrl;
          image.alt = "";
          image.addEventListener("error", function () {
            image.remove();
          });
          art.append(image);
        } else {
          art.textContent = "ROMA";
        }
        row.append(art);

        const details = document.createElement("div");
        details.className = "cart-item-details";
        const name = document.createElement("h3");
        name.textContent = item.name;
        const material = document.createElement("p");
        material.textContent = item.material;
        const price = document.createElement("p");
        price.className = "cart-item-price";
        price.textContent = formatter.format(item.price * item.quantity);
        details.append(name, material, price);

        const controls = document.createElement("div");
        controls.className = "cart-item-controls";
        const decreaseButton = createActionButton(
          "−",
          "decrease",
          item.id,
          "cart-quantity-button",
          "Decrease quantity of " + item.name,
        );
        decreaseButton.disabled = !storageAvailable || item.quantity <= 1;
        controls.append(decreaseButton);
        const itemQuantity = document.createElement("span");
        itemQuantity.className = "cart-item-quantity";
        itemQuantity.textContent = String(item.quantity);
        itemQuantity.setAttribute("aria-label", "Quantity " + item.quantity);
        controls.append(itemQuantity);
        controls.append(
          createActionButton(
            "+",
            "increase",
            item.id,
            "cart-quantity-button",
            "Increase quantity of " + item.name,
          ),
          createActionButton(
            "Remove",
            "remove",
            item.id,
            "cart-remove-button",
            "Remove " + item.name + " from cart",
          ),
        );

        row.append(details, controls);
        cartItems.append(row);
      });
    }

    const total = items.reduce(function (sum, item) {
      return sum + item.price * item.quantity;
    }, 0);
    subtotal.textContent = formatter.format(total);
    checkoutLink.hidden = items.length === 0 || !storageAvailable;
    status.textContent = statusMessage;
  }

  function commit(nextItems, message) {
    if (!storageAvailable) {
      announce(statusMessage);
      return false;
    }

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextItems));
    } catch (error) {
      console.error("Could not save the cart.", error);
      storageAvailable = false;
      announce("The cart could not be saved. Check this browser's storage settings.");
      renderCart();
      openCart();
      return false;
    }

    items = nextItems;
    renderCart();
    announce(message);
    const snapshot = window.ModaciosCart.getItems();
    subscribers.forEach(function (subscriber) {
      subscriber(snapshot);
    });
    return true;
  }

  function add(product) {
    if (!storageAvailable) {
      announce(statusMessage);
      openCart();
      return false;
    }

    if (
      product === null ||
      typeof product !== "object" ||
      typeof product.id !== "string" ||
      product.id.length === 0 ||
      typeof product.name !== "string" ||
      typeof product.material !== "string" ||
      typeof product.price !== "number" ||
      !Number.isFinite(product.price) ||
      product.price <= 0 ||
      typeof product.imageUrl !== "string"
    ) {
      console.error("Could not add an invalid product to the cart.");
      announce("This product could not be added to your cart.");
      openCart();
      return false;
    }

    const existing = items.find(function (item) {
      return item.id === product.id;
    });
    let nextItems;
    if (existing) {
      if (existing.quantity >= Number.MAX_SAFE_INTEGER) {
        announce("The maximum quantity for this item has been reached.");
        return false;
      }
      nextItems = items.map(function (item) {
        if (item.id !== product.id) {
          return item;
        }
        return {
          id: product.id,
          name: product.name,
          material: product.material,
          price: product.price,
          imageUrl: product.imageUrl,
          quantity: item.quantity + 1,
        };
      });
    } else {
      nextItems = items.concat({
        id: product.id,
        name: product.name,
        material: product.material,
        price: product.price,
        imageUrl: product.imageUrl,
        quantity: 1,
      });
    }

    return commit(nextItems, product.name + " added to your cart.");
  }

  function updateQuantity(productId, change) {
    const current = items.find(function (item) {
      return item.id === productId;
    });
    if (!current) {
      return;
    }
    if (change < 0 && current.quantity <= 1) {
      return;
    }
    if (change > 0 && current.quantity >= Number.MAX_SAFE_INTEGER) {
      announce("The maximum quantity for this item has been reached.");
      return;
    }

    const nextItems = items.map(function (item) {
      return item.id === productId
        ? Object.assign({}, item, { quantity: item.quantity + change })
        : item;
    });
    commit(nextItems, "Cart quantity updated.");
  }

  function remove(productId) {
    const removed = items.find(function (item) {
      return item.id === productId;
    });
    if (!removed) {
      return;
    }
    commit(
      items.filter(function (item) {
        return item.id !== productId;
      }),
      removed.name + " removed from your cart.",
    );
  }

  function openCart() {
    previousFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add("cart-open");
    toggle.setAttribute("aria-expanded", "true");
    closeButton.focus();
  }

  function closeCart() {
    overlay.hidden = true;
    document.body.classList.remove("cart-open");
    toggle.setAttribute("aria-expanded", "false");
    const target = previousFocus && previousFocus.isConnected ? previousFocus : toggle;
    target.focus();
  }

  toggle.addEventListener("click", openCart);
  closeButton.addEventListener("click", closeCart);
  backdrop.addEventListener("click", closeCart);

  cartItems.addEventListener("click", function (event) {
    const button = event.target.closest("[data-cart-action]");
    if (!button) {
      return;
    }

    const productId = button.dataset.productId;
    if (button.dataset.cartAction === "increase") {
      updateQuantity(productId, 1);
    } else if (button.dataset.cartAction === "decrease") {
      updateQuantity(productId, -1);
    } else if (button.dataset.cartAction === "remove") {
      remove(productId);
    }
  });

  document.addEventListener("keydown", function (event) {
    if (overlay.hidden) {
      return;
    }
    if (event.key === "Escape") {
      closeCart();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }

    const focusable = Array.from(
      drawer.querySelectorAll("button:not([disabled])"),
    );
    if (focusable.length === 0) {
      event.preventDefault();
      drawer.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  items = loadCart();
  renderCart();

  window.ModaciosCart = {
    add: add,
    getItems: function () {
      return items.map(function (item) {
        return Object.assign({}, item);
      });
    },
    isAvailable: function () {
      return storageAvailable;
    },
    subscribe: function (subscriber) {
      if (typeof subscriber !== "function") {
        throw new TypeError("A cart update listener must be a function.");
      }
      subscribers.push(subscriber);
    },
  };
})();

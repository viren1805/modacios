(function () {
  const layout = document.getElementById("checkout-layout");
  const message = document.getElementById("checkout-message");
  const itemsContainer = document.getElementById("checkout-items");
  const subtotal = document.getElementById("checkout-subtotal");
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  function showMessage(text) {
    message.append(document.createTextNode(text + " "));
    const link = document.createElement("a");
    link.href = "modacious.html#collection";
    link.textContent = "Return to the collection.";
    message.append(link);
  }

  function renderCheckout() {
    message.replaceChildren();
    message.hidden = false;
    itemsContainer.replaceChildren();
    layout.hidden = true;

    if (!window.ModaciosCart.isAvailable()) {
      showMessage("The saved cart could not be loaded.");
      return;
    }

    const items = window.ModaciosCart.getItems();
    if (items.length === 0) {
      showMessage("Your cart is empty.");
      return;
    }

    const amount = items.reduce(function (total, item) {
      return total + item.price * item.quantity;
    }, 0);

    items.forEach(function (item) {
      const row = document.createElement("article");
      row.className = "checkout-item";

      const art = document.createElement("div");
      art.className = "checkout-item-art";
      if (item.imageUrl) {
        const image = document.createElement("img");
        image.src = item.imageUrl;
        image.alt = "";
        image.addEventListener("error", function () {
          image.remove();
        });
        art.append(image);
      } else {
        art.textContent = "ROMA";
      }

      const details = document.createElement("div");
      details.className = "checkout-item-details";
      const name = document.createElement("h3");
      name.textContent = item.name;
      const material = document.createElement("p");
      material.textContent = item.material;
      const quantity = document.createElement("p");
      quantity.textContent = "Quantity " + item.quantity;
      details.append(name, material, quantity);

      const price = document.createElement("strong");
      price.className = "checkout-item-price";
      price.textContent = formatter.format(item.price * item.quantity);
      row.append(art, details, price);
      itemsContainer.append(row);
    });

    subtotal.textContent = formatter.format(amount);
    message.hidden = true;
    layout.hidden = false;
  }

  window.ModaciosCart.subscribe(renderCheckout);
  renderCheckout();
})();

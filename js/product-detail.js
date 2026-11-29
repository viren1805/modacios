(function () {
  const detail = document.getElementById("product-detail");
  const message = document.getElementById("detail-message");
  const recommendations = document.getElementById("recommendations");
  const recommendationGrid = document.getElementById("recommendation-grid");
  const addButton = document.getElementById("detail-add-to-cart");
  let currentProduct = null;

  addButton.addEventListener("click", function () {
    if (!currentProduct || !window.ModaciosCart.add(currentProduct)) {
      return;
    }

    addButton.textContent = "ADDED TO CART";
    addButton.setAttribute("aria-label", currentProduct.name + " added to cart");
    window.setTimeout(function () {
      addButton.textContent = "ADD TO CART";
      addButton.removeAttribute("aria-label");
    }, 1400);
  });

  function formatPrice(price) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(price);
  }

  function createRecommendation(product) {
    const card = document.createElement("a");
    const art = document.createElement("div");
    const name = document.createElement("h3");
    const details = document.createElement("span");

    card.className = "piece";
    card.href = "product.html?id=" + encodeURIComponent(product.id);
    art.className = "arch";
    art.style.setProperty(
      "--bg",
      "linear-gradient(160deg, " + product.color + ", #2e2420)",
    );

    if (product.imageUrl) {
      const image = document.createElement("img");
      image.className = "product-image";
      image.src = product.imageUrl;
      image.alt = product.name;
      image.addEventListener("error", function () {
        image.remove();
      });
      art.append(image);
    }

    name.textContent = product.name;
    details.textContent = product.material + " · " + formatPrice(product.price);
    card.append(art, name, details);
    return card;
  }

  function renderRecommendations(products, currentProduct) {
    const suggestedProducts = products
      .filter(function (product) {
        return product.id !== currentProduct.id;
      })
      .slice(0, 2);

    if (suggestedProducts.length === 0) {
      return;
    }

    suggestedProducts.forEach(function (product) {
      recommendationGrid.append(createRecommendation(product));
    });
    recommendations.hidden = false;
  }

  async function renderProduct() {
    message.replaceChildren();
    detail.hidden = true;
    currentProduct = null;
    addButton.disabled = true;
    recommendations.hidden = true;
    recommendationGrid.replaceChildren();
    document.querySelectorAll(".detail-image").forEach(function (image) {
      image.remove();
    });

    const productId = new URLSearchParams(window.location.search).get("id");
    let products;
    let product;

    try {
      products = await window.ModaciosProducts.getAll();
      product = products.find(function (item) {
        return item.id === productId;
      });
    } catch (error) {
      console.error("Could not load product details.", error);
      message.textContent = "This piece could not be loaded. Please try again later.";
      return;
    }

    if (!product) {
      message.append(document.createTextNode("This piece could not be found. "));
      const link = document.createElement("a");
      link.href = "modacious.html#collection";
      link.textContent = "Return to the collection.";
      message.append(link);
      return;
    }

    currentProduct = product;
    addButton.disabled = !window.ModaciosCart.isAvailable();
    document.title = product.name + " | Modacios";
    document.getElementById("detail-name").textContent = product.name;
    document.getElementById("detail-material").textContent = product.material;
    document.getElementById("detail-price").textContent = formatPrice(product.price);
    document.getElementById("detail-description").textContent =
      product.description || "A considered piece from the Modacios collection.";
    document.getElementById("detail-about").textContent =
      product.about || "Created with care as part of the Modacios collection.";

    const art = document.getElementById("detail-art");
    art.style.setProperty(
      "--detail-bg",
      "linear-gradient(145deg, " + product.color + ", #2e2420 78%)",
    );
    if (product.imageUrl) {
      const image = document.createElement("img");
      image.className = "detail-image";
      image.src = product.imageUrl;
      image.alt = product.name;
      art.append(image);
    }

    detail.hidden = false;
    renderRecommendations(products, product);
  }

  renderProduct();
  window.ModaciosProducts.subscribe(renderProduct);
})();
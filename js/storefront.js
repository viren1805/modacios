(function () {
  const island = document.getElementById("island");
  const menuToggle = document.getElementById("menu-toggle");
  const siteMenu = document.getElementById("site-menu");
  const label = document.getElementById("lbl");
  const flash = document.getElementById("flash");
  const storm = document.getElementById("storm");
  const bolt = document.getElementById("bolt");
  const productGrid = document.getElementById("product-grid");
  const productMessage = document.getElementById("product-message");
  const romanJourney = document.getElementById("roman-journey");
  const romanViewport = document.getElementById("roman-viewport");
  const collectionSection = document.getElementById("collection");
  const romanCount = document.getElementById("roman-count");
  const romanTitle = document.getElementById("roman-title");
  const romanDescription = document.getElementById("roman-description");
  const root = document.documentElement;

  let struck = false;
  let strikeTimeout;
  let ticking = false;
  let activeRomanChapter = -1;

  function setMenuOpen(isOpen) {
    island.classList.toggle("open", isOpen);
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  }

  menuToggle.addEventListener("click", function () {
    setMenuOpen(!island.classList.contains("open"));
  });

  siteMenu.addEventListener("click", function (event) {
    if (event.target.closest("a")) {
      setMenuOpen(false);
    }
  });

  function strike() {
    struck = true;
    flash.classList.remove("go");
    void flash.offsetWidth;
    flash.classList.add("go");
    bolt.classList.remove("on");
    void bolt.offsetWidth;
    bolt.classList.add("on");
    island.classList.add("strike");
    storm.classList.add("active");
    label.textContent = "JOVE THUNDERS";

    window.clearTimeout(strikeTimeout);
    strikeTimeout = window.setTimeout(function () {
      island.classList.remove("strike");
      label.textContent = "MODACIOS";
    }, 2600);
  }

  function updateRomanScene(prefersReducedMotion) {
    const scrollDistance = romanJourney.offsetHeight - window.innerHeight;
    const sectionTop = romanJourney.getBoundingClientRect().top;
    const progress =
      prefersReducedMotion || scrollDistance <= 0
        ? 0
        : Math.max(0, Math.min(1, -sectionTop / scrollDistance));

    romanViewport.style.setProperty("--roman-progress", progress * 100 + "%");
    romanViewport.style.setProperty("--roman-sun-shift", progress * 10 + "vw");
    romanViewport.style.setProperty("--roman-hill-shift", -progress * 3 + "vw");
    romanViewport.style.setProperty("--roman-far-shift", -progress * 7 + "vw");
    romanViewport.style.setProperty("--roman-city-shift", -progress * 14 + "vw");
    romanViewport.style.setProperty("--roman-front-shift", progress * 18 + "vw");

    const chapter = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
    if (chapter === activeRomanChapter) {
      return;
    }

    const chapters = [
      {
        count: "I · III",
        title: "A CITY IS BORN",
        description:
          "On the banks of the Tiber, Rome begins with stone, ritual and ambition.",
      },
      {
        count: "II · III",
        title: "ROADS TO THE WORLD",
        description:
          "Legions and engineers carry Roman life from the Forum to distant frontiers.",
      },
      {
        count: "III · III",
        title: "ROMA AETERNA",
        description:
          "Empires pass; the arches, roads and stories remain.",
      },
    ];
    const currentChapter = chapters[chapter];
    romanViewport.dataset.chapter = String(chapter);
    romanCount.textContent = currentChapter.count;
    romanTitle.textContent = currentChapter.title;
    romanDescription.textContent = currentChapter.description;
    activeRomanChapter = chapter;
  }

  function updateCollectionBackdrop(prefersReducedMotion) {
    const sectionTop = collectionSection.getBoundingClientRect().top;
    const scrollRange = window.innerHeight + collectionSection.offsetHeight;
    const progress = prefersReducedMotion
      ? 0
      : Math.max(
          0,
          Math.min(1, (window.innerHeight - sectionTop) / scrollRange),
        );
    const shift = progress * 54;

    collectionSection.style.setProperty(
      "--collection-far-shift",
      shift * 0.28 + "px",
    );
    collectionSection.style.setProperty(
      "--collection-mid-shift",
      shift * 0.58 + "px",
    );
    collectionSection.style.setProperty("--collection-near-shift", shift + "px");
  }

  function updateStorm() {
    ticking = false;
    const scrollY = window.scrollY || 0;
    const viewportHeight = window.innerHeight;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    root.style.setProperty("--sy", scrollY);

    if (scrollY > 30 && !struck && !prefersReducedMotion) {
      strike();
    }

    if (scrollY <= 30 && struck) {
      struck = false;
      bolt.classList.remove("on");
      bolt.style.opacity = "0";
      storm.style.opacity = "0";
      storm.classList.remove("active");
    }

    if (struck) {
      const travel = scrollY - 30;
      const top = viewportHeight * 0.62 - travel * 0.65;
      const height = bolt.getBoundingClientRect().height || 200;
      bolt.style.transform = "translateY(" + top + "px)";
      const boltOpacity = Math.max(
        0,
        Math.min(1, (top + height) / (viewportHeight * 0.35)),
      );
      const stormFade = Math.max(0, 1 - travel / (viewportHeight * 0.72));
      const opacity = boltOpacity * stormFade;
      bolt.style.opacity = String(opacity);
      storm.style.opacity = String(opacity * 0.94);
      storm.classList.toggle("active", opacity > 0);
    }

    updateRomanScene(prefersReducedMotion);
    updateCollectionBackdrop(prefersReducedMotion);
  }

  function scheduleScrollUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateStorm);
    }
  }

  window.addEventListener("scroll", scheduleScrollUpdate, { passive: true });
  window.addEventListener("resize", scheduleScrollUpdate);

  function formatPrice(price) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(price);
  }

  function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";
    const link = document.createElement("a");
    link.className = "piece";
    link.href = "product.html?id=" + encodeURIComponent(product.id);

    const arch = document.createElement("div");
    arch.className = "arch";
    arch.style.setProperty(
      "--bg",
      "linear-gradient(160deg, " + product.color + ", #2e2420)",
    );

    if (product.imageUrl) {
      const image = document.createElement("img");
      image.className = "product-image";
      image.src = product.imageUrl;
      image.alt = product.name;
      image.addEventListener("error", function () {
        productMessage.textContent =
          "A product image could not be loaded. Check its image URL in the admin page.";
        image.remove();
      });
      arch.append(image);
    }

    const name = document.createElement("h3");
    name.textContent = product.name;
    const details = document.createElement("span");
    details.textContent = product.material + " · " + formatPrice(product.price);

    link.append(arch, name, details);

    const addButton = document.createElement("button");
    addButton.className = "cart-add-button";
    addButton.type = "button";
    addButton.textContent = "ADD TO CART";
    addButton.setAttribute("aria-label", "Add " + product.name + " to cart");
    addButton.disabled = !window.ModaciosCart.isAvailable();
    addButton.addEventListener("click", function () {
      if (!window.ModaciosCart.add(product)) {
        return;
      }
      addButton.textContent = "ADDED";
      addButton.setAttribute("aria-label", product.name + " added to cart");
      window.setTimeout(function () {
        addButton.textContent = "ADD TO CART";
        addButton.setAttribute("aria-label", "Add " + product.name + " to cart");
      }, 1400);
    });

    card.append(link, addButton);
    return card;
  }

  async function renderProducts() {
    try {
      const products = await window.ModaciosProducts.getAll();
      productGrid.replaceChildren();
      productMessage.textContent = "";

      if (products.length === 0) {
        productMessage.textContent =
          "The collection is being prepared. Add products in the admin page.";
        return;
      }

      products.forEach(function (product) {
        productGrid.append(createProductCard(product));
      });
    } catch (error) {
      console.error("Could not load the product collection.", error);
      productMessage.textContent =
        "The collection could not be loaded. Make sure the shared server is running and try again.";
    }
  }

  window.addEventListener("focus", renderProducts);
  window.ModaciosProducts.subscribe(renderProducts);

  updateStorm();
  renderProducts();
})();

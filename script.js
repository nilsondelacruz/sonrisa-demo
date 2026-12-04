(function () {
  var c = window.SONRISA_CONFIG || {};
  var url = "https://wa.me/" + c.whatsappNumber + "?text=" + encodeURIComponent(c.whatsappMessage || "");
  document.querySelectorAll("[data-wa]").forEach(function (a) {
    a.href = url; a.target = "_blank"; a.rel = "noopener";
  });
  if (c.address) document.getElementById("addr").textContent = c.address;
  if (c.hours) document.getElementById("hours").textContent = c.hours;

  var burger = document.querySelector(".burger"), menu = document.getElementById("menu");
  burger.addEventListener("click", function () {
    var open = menu.classList.toggle("open");
    burger.setAttribute("aria-expanded", open);
  });
  menu.addEventListener("click", function (e) {
    if (e.target.tagName === "A") { menu.classList.remove("open"); burger.setAttribute("aria-expanded", false); }
  });
})();

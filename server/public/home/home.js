"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const card = $("#dish");
  const dishPhoto = $(".dish-photo");
  const result = $(".result");
  const status = $("#vote-status");
  const undo = $(".undo");
  const sound = $(".sound");
  const data = JSON.parse($("#demo-data").textContent);
  const modes = Object.fromEntries(["cook-in", "dine-out"].map(mode => [
    mode, { cards: data.filter(dish => dish.mode === mode), votes: [] },
  ]));
  // Alex is the other voter in this local, two-person preview.
  const alexLikes = new Set(["r7", "r3", "d3", "d8"]);
  const cues = { like: "swipe_like", pass: "swipe_pass", match: "dinner_bell" };
  const players = new Map();
  let mode = "cook-in";
  let audible = false;
  let busy = false;
  let drag = null;
  const photo = dish => "/home-media/" + dish.id + ".webp";
  const modeLabel = () => mode === "cook-in" ? "Cook In" : "Dine Out";

  function playCue(cue) {
    if (!audible) return;
    if (!players.has(cue)) players.set(cue, new Audio("/assets/sounds/" + cues[cue] + ".wav"));
    const player = players.get(cue);
    player.currentTime = 0;
    player.play().catch(() => {});
  }

  function celebrate() {
    if (reducedMotion.matches) return;
    const colors = ["#ff6b35", "#ffd93d", "#ff6b9d", "#4ecdc4", "#fff", "#9b5de5"];
    const layer = $(".confetti");
    const travel = layer.clientWidth;
    for (let i = 0; i < 40; i++) {
      const piece = document.createElement("i");
      const side = i % 2 ? 1 : -1;
      const dx = side * travel * (.16 + Math.random() * .8);
      const dy = layer.clientHeight * (.35 + Math.random() * .58);
      piece.style.left = side > 0 ? "0" : "98%";
      piece.style.background = colors[i % colors.length];
      layer.append(piece);
      const flight = piece.animate([
        { transform: "translate(0, 0) rotate(0deg)", opacity: 0 },
        { opacity: 1, offset: .05 },
        { transform: 'translate(' + dx * .65 + 'px,' + -dy + 'px) rotate(170deg)', offset: .48, easing: "ease-in" },
        { transform: 'translate(' + dx + 'px,30px) rotate(480deg)', opacity: 0 },
      ], { duration: 1100 + Math.random() * 450, delay: Math.random() * 180, easing: "ease-out" });
      flight.onfinish = () => piece.remove();
    }
  }

  function resetPosition() {
    drag = null;
    card.classList.remove("leaving", "dragging");
    card.style.transform = "";
    card.style.boxShadow = "";
    $(".stamp").style.opacity = "0";
  }

  function render() {
    const { cards, votes } = modes[mode];
    const last = votes.at(-1);
    const match = last?.vote === "like" && alexLikes.has(last.dish.id);
    const ended = match || votes.length === cards.length;
    const current = cards[votes.length];
    resetPosition();
    $(".confetti").replaceChildren();
    undo.disabled = !votes.length;
    all("[data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
    all("[data-vote]").forEach(button => { button.disabled = ended; });
    card.hidden = ended;
    result.hidden = !ended;
    $(".card-recipe").hidden = !current?.recipe;
    $(".matched-recipe").hidden = !match || !last?.dish.recipe;
    if (ended) {
      $(".result-label").textContent = match ? "It’s a match" : "Round complete";
      $("h2", result).textContent = match ? (mode === "cook-in" ? last.dish.name : last.dish.restaurant) : "Different tastes this round.";
      $("p", result).textContent = match ? "You and Alex both liked " + last.dish.name + "." : "You and Alex didn’t pick the same dinner. Try the deck again.";
      $(".result-art").style.backgroundImage = match ? 'url("' + photo(last.dish) + '")' : "";
      status.textContent = $(".result-label").textContent + ". " + $("p", result).textContent;
      return;
    }
    dishPhoto.src = photo(current);
    $(".dish-name").textContent = current.name;
    $(".dish-meta").textContent = current.cookTime ? current.cuisine + " · " + current.cookTime : current.restaurant + " · Sample place";
    $(".dish-detail").textContent = current.description;
    $(".counter").textContent = [votes.length + 1, cards.length].map(n => String(n).padStart(2, "0")).join(" / ");
    $(".card-tag").textContent = modeLabel();
    const behind = cards[(votes.length + 1) % cards.length];
    const far = cards[(votes.length + 2) % cards.length];
    $(".back-near").style.backgroundImage = 'linear-gradient(#33271e38,#17100de0),url("' + photo(behind) + '")';
    $(".back-far").style.backgroundImage = 'linear-gradient(#33271e70,#12100ed9),url("' + photo(far) + '")';
    status.textContent = modeLabel() + ", card " + (votes.length + 1) + " of " + cards.length + ". " + current.name;
  }

  function showDirection(direction, intensity) {
    card.dataset.direction = direction;
    const stamp = $(".stamp");
    stamp.textContent = direction === "like" ? "YUMMY" : "NOPE";
    stamp.style.opacity = intensity;
    const rgb = direction === "like" ? "72,225,156" : "255,95,85";
    card.style.boxShadow = 'inset 0 0 0 3px rgba(' + rgb + ',' + intensity + '), 0 0 0 3px rgba(' + rgb + ',' + intensity + ')';
  }

  function vote(direction) {
    if (busy || card.hidden) return;
    busy = true;
    drag = null;
    const { cards, votes } = modes[mode];
    const dish = cards[votes.length];
    const isMatch = direction === "like" && alexLikes.has(dish.id);
    const focusInDeck = $(".demo-inner").contains(document.activeElement);
    $(".drag-hint").hidden = true;
    playCue(direction);
    card.classList.remove("dragging");
    showDirection(direction, 1);
    card.classList.add("leaving");
    const sign = direction === "like" ? 1 : -1;
    card.style.transform = 'translateX(' + (sign * 95) + '%) rotate(' + (sign * 21) + 'deg)';
    window.setTimeout(() => {
      votes.push({ dish, vote: direction });
      render();
      busy = false;
      if (isMatch) { celebrate(); playCue("match"); }
      if (!result.hidden && focusInDeck) $(".restart").focus({ preventScroll: true });
    }, reducedMotion.matches ? 0 : 220);
  }

  all("[data-vote]").forEach(button => button.addEventListener("click", () => vote(button.dataset.vote)));
  all("[data-mode]").forEach(button => button.addEventListener("click", () => {
    if (busy || mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    render();
  }));
  undo.addEventListener("click", () => {
    if (busy) return;
    modes[mode].votes.pop();
    render();
    if (undo.disabled) card.focus({ preventScroll: true });
  });
  $(".restart").addEventListener("click", () => {
    modes[mode].votes = [];
    render();
    card.focus({ preventScroll: true });
  });
  sound.addEventListener("click", () => {
    audible = !audible;
    sound.setAttribute("aria-pressed", String(audible));
    sound.title = audible ? "Mute demo sound" : "Turn demo sound on";
    $("use", sound).setAttribute("href", audible ? "#i-speaker" : "#i-muted");
    if (!audible) players.forEach(player => player.pause());
  });

  card.tabIndex = 0;
  card.setAttribute("aria-label", "Dish card. Use the left arrow to pass or the right arrow to like.");
  card.addEventListener("keydown", event => {
    if (event.target !== card) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    if (!event.repeat) vote(event.key === "ArrowRight" ? "like" : "pass");
  });
  card.addEventListener("pointerdown", event => {
    if (event.target.closest("button") || busy || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    card.setPointerCapture(event.pointerId);
    card.classList.add("dragging");
  });
  card.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    card.style.transform = 'translate(' + x + 'px,' + Math.max(-16, Math.min(16, y * .15)) + 'px) rotate(' + Math.max(-19, Math.min(19, x / 8)) + 'deg)';
    showDirection(x > 0 ? "like" : "pass", Math.min(1, Math.abs(x) / 85));
  });
  card.addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (Math.abs(x) > Math.min(68, card.clientWidth * .2) && Math.abs(x) > Math.abs(y)) vote(x > 0 ? "like" : "pass");
    else resetPosition();
  });
  card.addEventListener("lostpointercapture", () => { if (drag) resetPosition(); });
  card.addEventListener("pointercancel", resetPosition);

  const chapters = all(".chapters details");
  const descriptions = {
    cook: "a Homemade Ramen card being swiped right",
    places: "a sample Wagyu Burger restaurant card",
    practice: "the practice swipe tutorial",
    outcome: "the directions and delivery actions for a restaurant match",
    group: "the Friends room and invite controls",
    match: "a Homemade Margherita Pizza group match with confetti",
  };
  chapters.forEach(chapter => chapter.addEventListener("toggle", () => {
    if (!chapter.open) return;
    chapters.forEach(other => { if (other !== chapter) other.open = false; });
    chapter.dataset.images.split(",").forEach((key, index) => {
      const anchor = $(index ? ".phone-shot.rear" : ".phone-shot.front");
      const url = "/home-media/build18-" + key + ".webp";
      anchor.href = url;
      $("img", anchor).src = url;
      $("img", anchor).alt = "Enlarge " + descriptions[key];
    });
  }));

  const dialog = $("#preview");
  const video = $("video", dialog);
  $("[data-preview]").addEventListener("click", event => {
    if (!dialog.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    dialog.showModal();
    if (!video.src) video.src = event.currentTarget.href;
    video.currentTime = 0;
    video.play().catch(() => {});
  });
  dialog.addEventListener("close", () => video.pause());

  const recipeDialog = $("#recipe-dialog");
  const checked = new Set();
  function showRecipe(dish) {
    if (!dish?.recipe) return;
    $("#recipe-title").textContent = dish.name;
    $(".recipe-meta").textContent = dish.cookTime + " · Serves " + dish.servings;
    const ingredients = $(".ingredients");
    ingredients.replaceChildren();
    for (const group of dish.recipe.ingredients) {
      if (group.title) {
        const heading = document.createElement("h4");
        heading.textContent = group.title;
        ingredients.append(heading);
      }
      for (const item of group.items) {
        const label = document.createElement("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        const id = dish.id + "/" + item;
        checkbox.checked = checked.has(id);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) checked.add(id);
          else checked.delete(id);
        });
        const text = document.createElement("span");
        text.textContent = item;
        label.append(checkbox, text);
        ingredients.append(label);
      }
    }
    $(".steps").replaceChildren(...dish.recipe.steps.map(step => {
      const item = document.createElement("li");
      item.textContent = step;
      return item;
    }));
    recipeDialog.showModal();
    recipeDialog.scrollTop = 0;
  }
  $(".card-recipe").addEventListener("click", () => {
    if (!busy) showRecipe(modes[mode].cards[modes[mode].votes.length]);
  });
  $(".matched-recipe").addEventListener("click", () => showRecipe(modes[mode].votes.at(-1)?.dish));

  all("dialog").forEach(modal => {
    $(".modal-bar button", modal).addEventListener("click", () => modal.close());
    modal.addEventListener("click", event => {
      if (event.target !== modal) return;
      const rect = modal.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
    });
  });

  const logo = $(".launch img");
  const replay = $(".replay");
  const still = "/assets/images/splash-crossed-forks.webp";
  let flightBlob;
  let flightUrl;
  let run = 0;
  async function launch() {
    const currentRun = ++run;
    if (reducedMotion.matches) return;
    try {
      if (!flightBlob) {
        const response = await fetch("/assets/images/splash-fork-flight.webp");
        if (!response.ok) return;
        flightBlob = await response.blob();
      }
      if (currentRun !== run) return;
      if (flightUrl) URL.revokeObjectURL(flightUrl);
      flightUrl = URL.createObjectURL(flightBlob);
      logo.src = flightUrl;
      logo.alt = "The crossed forks fly into a heart-shaped fork";
    } catch { logo.src = still; }
  }
  function syncMotion() {
    ++run;
    logo.src = still;
    logo.alt = "ForkIt’s crossed forks";
    replay.hidden = reducedMotion.matches;
  }
  replay.addEventListener("click", launch);
  reducedMotion.addEventListener("change", syncMotion);
  syncMotion();
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        launch();
      }
    }, { threshold: .5 });
    observer.observe(logo);
  }
  render();
  document.documentElement.classList.add("interactive");
})();

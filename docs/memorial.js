const memorialPhotoDescriptions = [
    'Curled up on a plaid blanket', 'Sleeping on a patterned pillow', 'Curled up on the white bedding',
    'As a kitten, cleaning her paw', 'Cleaning herself as a kitten', 'Stretched out beside the monitor',
    'Keeping watch by the glowing monitor', 'Nestled on a towel at the desk', 'Resting behind my head on the chair',
    'Standing behind my shoulders', 'Balancing across my shoulders', 'At the keyboard in front of the monitor',
    'Asleep in her bed beside the desk', 'Curled up on her cat tower', 'Curled up on the computer chair',
    'Looking up from the chair cushion', 'Asleep across the chair, one paw hanging down',
    'Sitting tall in the office chair · 2012', 'Keeping watch from her tower · 2014',
    'Tucked into the top of her tower · 2023', 'Asleep in the drawer · 2012',
    'Peeking out of the drawer · 2012', 'A paw on my jeans · 2012',
    'Curled up by the window · 2019', 'Afternoon light by the window · 2024',
    'Two white paws over the edge of her bed · 2011', 'Looking back from the blankets · 2014',
    'Paws tucked under her chin · 2018', 'A morning on the white sheets · 2020',
    'Emerald eyes · 2024', 'Stretched out in her sleep · 2025',
    'By the window · April 2026', 'Surveying the room from above · 2014',
    'The jeans were hers, too · 2012'
  ];
const memorialPhotoMemories = new Map(
  Array.from(document.querySelectorAll('#poems [data-memory-photo]'), verse => [Number(verse.dataset.memoryPhoto), verse])
);
const openMemorialViewer = (() => {
  const viewer = document.querySelector('#viewer');
  const gallery = document.querySelector('#gallery');
  const poems = document.querySelector('#poems');
  const photo = document.querySelector('#photo');
  const memory = document.querySelector('#photo-memory');
  const kitten = [4, 5, 6], work = [7, 8, 9, 10, 11, 12, 13, 14], chair = [15, 16, 17];
  const album = {
    kitten: ['Early days', kitten],
    work: ['Keeping watch', work, 13],
    chair: ['The warm chair', chair, 16],
    favorites: ['Her favorite places', [18, 19, 20, 21, 22, 24, 25]],
    discoveries: ['Little discoveries', [23, 34, 33]],
    years: ['Through the years', [26, 27, 28, 29, 30, 31, 32]],
    quiet: ['Quiet hours', [2, 3], 2],
    overlook: ['The last overlook', [1], 1]
  };
  const pages = Object.values(album);
  const readingOrder = pages.flatMap(([, ids]) => ids);
  const chapters = {
    ...album,
    all: ['Photo album', readingOrder],
    // The river pairs the later chair photo with 2012. In the album it appears only once.
    places: [album.favorites[0], [18, 16, ...album.favorites[1].slice(1)]],
    monitor: ['At the computer', [...kitten, ...work]]
  };
  document.querySelector('#album-label').textContent = 'View all ' + readingOrder.length + ' photos';
  const photoEdition = new URLSearchParams(location.search).has('photos');
  const photoPath = id => 'photos/' + String(id).padStart(2, '0') + '.webp';

  function buildPhotoMemorial() {
    document.title = 'Photo memorial · The Lead Programmer’s Chair';
    document.body.classList.add('photo-edition');
    const deskLink = new URL(location.href);
    deskLink.searchParams.delete('photos');
    deskLink.hash = '';
    document.querySelector('.wordmark').href = deskLink.href;
    const walk = document.querySelector('nav a');
    walk.href = deskLink.href + '#memorial';
    walk.textContent = 'Walk the river';
    const book = document.querySelector('#desk');
    const intro = document.querySelector('.intro');
    intro.querySelector('.primary').remove();
    intro.querySelector('.resume-walk').remove();
    intro.querySelector('.visit-options').remove();
    book.replaceChildren(intro);
    for (const [title, ids, verseId] of pages) {
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = title;
      const prints = document.createElement('div');
      prints.className = 'album-prints';
      for (const id of ids) {
        const print = document.createElement('button');
        print.dataset.open = 'all';
        print.dataset.photo = id;
        const image = new Image();
        image.loading = 'lazy';
        image.alt = '';
        image.src = photoPath(id);
        const label = document.createElement('span');
        label.textContent = memorialPhotoDescriptions[id - 1];
        print.append(image, label);
        prints.append(print);
      }
      section.append(heading, prints);
      if (verseId) {
        const verse = memorialPhotoMemories.get(verseId).cloneNode(true);
        verse.className = 'album-verse';
        section.append(verse);
      }
      book.append(section);
    }
  }

  if (photoEdition) {
    buildPhotoMemorial();
  } else {
    // Keep the photo edition independent of WebGL, the desk model and river audio.
    // Fetch in parallel, executing in dependency order after the DOM is ready.
    for (const src of [
      'vendor/three.min.js', 'coat.js', 'desk.js?v=chair-back', 'river-walk.js?v=favorite-places',
      'river-shore.js?v=lantern-drift', 'river-portrait.js?v=refined-finale',
      'river-sounds.js?v=soaked', 'river-audio.js?v=river-evening',
      'river-gi.js?v=bridge-joins', 'river-shadows.js?v=raster-shadow-full',
      'river-display.js?v=taskbar-bounds', 'river-wildlife.js?v=lake-glints', 'river-details.js?v=favorite-places', 'river-ao.js',
      'river-sky.js?v=silver-path', 'river-furniture.js?v=chair-back',
      'river-places.js?v=chair-back', 'garden.js?v=lantern-drift'
    ]) {
      const script = document.createElement('script');
      script.async = false;
      script.src = src;
      document.head.append(script);
    }
  }
  let slides = [], position = 0;
  function showPhoto() {
    const id = slides[position];
    photo.src = photoPath(id);
    photo.alt = memorialPhotoDescriptions[id - 1];
    let caption = 'A few old memories with my friend.';
    if (id === 4 || id === 5) caption = 'Protecting me while I worked as kitten:';
    if (id === 6) caption = 'Keeping guard of my monitor in the early days:';
    if (work.includes(id)) caption = 'And years later protecting my computer from all sides...';
    if (chair.includes(id)) caption = 'As an old lady she loved stealing warm computer chairs to become the lead programmer:';
    document.querySelector('#caption').textContent = photoEdition || id>=18 ? photo.alt : caption.replace(/:$/, '.');
    const verse = memorialPhotoMemories.get(id);
    memory.replaceChildren();
    if (verse) memory.append(...verse.cloneNode(true).childNodes);
    memory.hidden = !verse;
    document.querySelector('#count').textContent = (position + 1) + ' / ' + slides.length;
  }
  function step(delta) {
    position = (position + delta + slides.length) % slides.length;
    showPhoto();
  }
  function open(key,photoId) {
    const reading = key === 'poems';
    gallery.hidden = reading;
    poems.hidden = !reading;
    document.querySelector('#dialog-title').textContent = reading ? 'A few old memories with my friend' : chapters[key][0];
    if (!reading) {
      slides = chapters[key][1];
      position = Math.max(0, slides.indexOf(Number(photoId)));
      showPhoto();
    }
    viewer.showModal();
    viewer.scrollTop = 0;
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open]');
    if (trigger) open(trigger.dataset.open,trigger.dataset.photo);
  });
  document.querySelector('#previous').onclick = () => step(-1);
  document.querySelector('#next').onclick = () => step(1);
  document.querySelector('.close').onclick = () => viewer.close();
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const rect = viewer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (gallery.hidden) return;
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  });
  return open;
})();

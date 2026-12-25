export type Locale = "fr" | "en";

const fr = {
  siteDescription:
    "Portfolio d'astrophotographie : ciel profond, lunaire, solaire et planétaire. Détails d'acquisition, matériel et traitement de chaque image.",
  nav: {
    main: "Navigation principale",
    gallery: "Galerie",
    about: "À propos",
    planetarium: "Planétarium",
    switchLanguage: "Passer en anglais",
    switchLanguageShort: "EN",
  },
  logo: "Circumpolar — retour à la galerie",
  footer: {
    rights: "Toutes les images sont protégées.",
    madeWith: "Fait avec",
    github: "GitHub — code source de Circumpolar",
    instagram: "Instagram de Noctyris",
    bluesky: "Bluesky de Noctyris",
  },
  admin: {
    dashboard: "Ouvrir le tableau de bord",
    login: "Se connecter",
    back: "Retour à la galerie",
    logout: "Se déconnecter",
  },
  home: {
    metaTitle: "Galerie",
    heading: "Galerie",
    empty: "Aucune image pour le moment.",
    loadingGallery: "Chargement de la galerie…",
    loadingPhoto: "Chargement de la photo…",
    loadingDashboard: "Chargement du tableau de bord…",
  },
  controls: {
    filters: "Filtres",
    refine: "Affiner",
    sort: "Trier",
    sortBy: "Trier par",
    sortOrder: "Ordre de tri",
    order: "Ordre",
    descending: "Décroissant",
    descendingShort: "Desc.",
    ascending: "Croissant",
    ascendingShort: "Asc.",
    sortDescending: "Trier par ordre décroissant",
    sortAscending: "Trier par ordre croissant",
    group: "Grouper",
    groupBy: "Grouper par",
    updating: "Mise à jour de la galerie",
    date: "Date",
    descendingSummary: "décroissant",
    ascendingSummary: "croissant",
  },
  sortLabels: {
    capture_date: "Date de capture",
    upload_date: "Date de publication",
    title: "Titre",
    target: "Cible",
    target_category: "Catégorie",
    focal_length: "Focale",
    f_number: "Ouverture",
    bortle_class: "Classe de Bortle",
    id: "Référence",
  },
  groupLabels: {
    none: "Aucun",
    target_category: "Catégorie",
    optics: "Optique",
    camera: "Caméra",
    location: "Lieu",
    bortle_class: "Classe de Bortle",
    target: "Cible",
  },
  unspecified: "Non renseigné",
  imageWord: { one: "image", other: "images" },
  categories: {
    "Ciel profond": "Ciel profond",
    Lunaire: "Lunaire",
    Solaire: "Solaire",
    Planétaire: "Planétaire",
    "Système solaire": "Système solaire",
    "Open Field": "Open Field",
  } as Record<string, string>,
  details: {
    acquisition: "Acquisition",
    totalTime: "Temps total",
    focalLength: "Focale",
    aperture: "Ouverture",
    equipment: "Équipement",
    optics: "Optique",
    camera: "Caméra",
    mount: "Monture",
    accessories: "Accessoires",
    processing: "Traitement",
    sky: "Localisation & ciel",
    location: "Lieu",
    bortle: "Classe de Bortle",
    ra: "Ascension droite",
    dec: "Déclinaison",
    ref: "Réf.",
    published: "Publiée le",
  },
  viewer: {
    imageVersion: "Version de l'image",
    image: "Image",
    annotated: "Annotée",
    annotatedAlt: "(annotée)",
    enlarge: "Agrandir l'image",
    tapToEnlarge: "Toucher pour agrandir",
    clickToEnlarge: "Cliquer pour agrandir",
    unavailable: "Image indisponible",
    loadingImage: "Chargement de l’image…",
    zoomedAria: "Image agrandie",
    annotatedVersion: "Version annotée",
    closeZoom: "Fermer le zoom",
    loadingZoom: "Chargement du zoom…",
    zoomOut: "Dézoomer",
    zoomIn: "Zoomer",
    resetZoom: "Réinitialiser le zoom",
    gestures: "Molette · pincement · double-clic · glisser",
    zoomBadge: "Zoom",
  },
  modal: {
    close: "Fermer",
    viewFullPage: "Voir la page complète",
  },
  imagePage: {
    back: "Galerie",
  },
  about: {
    metaTitle: "À propos",
    metaDescription:
      "Noctyris, photographie amateur. Ciel profond, Lune, Soleil, planétaire, et les infos derrière chaque image.",
    ogTitle: "À propos — Noctyris",
    ogDescription:
      "Je fais des photos du ciel depuis le Morbihan, surtout en ciel profond. Mon matériel, comment je travaille et mes liens.",
    back: "Galerie",
    badge: "Astrophotographie amateur",
    name: "Noctyris",
    chipOptics: "Newton 150/750",
    chipLocation: "Morbihan",
    chipSpecialty: "Ciel profond & planétaire",
    whyTitle: "Pourquoi ce site",
    whyParagraphs: [
      "Tant qu'à photographier le ciel, autant en faire profiter tout le monde.",
      "En plus de ça, ce site mêle l'utile à l'agréable en faisant un portfolio.",
    ],
    workTitle: "Comment je travaille",
    steps: [
      {
        title: "Sur le terrain",
        text: "Alignement et prises de multiples photos pour éliminer le bruit de lecture en ayant assez de signal pour étirer les images",
      },
      {
        title: "Au traitement",
        text: "Siril pour le ciel profond, AutoStakkert! et Registax pour la Lune, le Soleil et les planètes, puis GIMP pour les finitions",
      },
      {
        title: "Les notes",
        text: "Matériel, filtres, poses, conditions...",
      },
    ],
    softwareTitle: "Les logiciels",
    gearTitle: "Le matériel",
    gear: [
      { label: "Optique principale", value: "Perl Bellatrix Newton 150/750" },
      { label: "Monture", value: "SynScan EQ3 motorisée" },
      { label: "Caméras", value: "Caméras dédiées type ZWO ASI" },
      { label: "Accessoires", value: "Barlow 2×, réducteur de focale ×0,5, filtres" },
    ],
    findTitle: "Me retrouver",
    code: "Voir le code du site",
  },
  errors: {
    notFoundCode: "Erreur 404",
    notFoundTitle: "Page introuvable",
    notFoundText:
      "Cette page n’existe pas ou a été déplacée. Les images, elles, sont toujours dans la galerie.",
    backToGallery: "Retour à la galerie",
    errorCode: "Une erreur est survenue",
    errorTitle: "Le ciel est momentanément couvert",
    errorText:
      "La page n’a pas pu être chargée. Tu peux réessayer ou revenir à la galerie.",
    retry: "Réessayer",
  },
  planetarium: {
    metaTitle: "Planétarium",
    metaDescription:
      "Mosaïque des images personnelles : chaque photo est posée dans le ciel à sa position et à son échelle.",
    heading: "Planétarium",
    categoriesLabel: "Catégories affichées",
    placedOne: "image placée",
    placedMany: "images placées",
    emptySelection: "Aucune image avec des coordonnées pour cette sélection.",
    emptyHint: "Ajoute des coordonnées (RA / Dec) aux images pour les placer dans le ciel.",
    selectCategory: "Sélectionne au moins une catégorie.",
    searchLabel: "Rechercher une image",
    searchPlaceholder: "Rechercher…",
    noSearchResults: "Aucune image ne correspond à cette recherche.",
    mosaicAria: "Mosaïque du ciel avec les photos posées à leurs coordonnées.",
    dragHint: "Glisser pour explorer · molette pour zoomer · cliquer une image pour l’ouvrir",
    zoomIn: "Zoomer",
    zoomOut: "Dézoomer",
    resetView: "Réinitialiser la vue",
    showCrosshair: "Afficher le réticule",
    hideCrosshair: "Masquer le réticule",
    viewPhoto: "Voir la photo",
    objectList: "Images placées dans le ciel",
    loading: "Chargement du planétarium…",
    unavailable: "Image indisponible",
  },
  languageBanner: {
    text: "This site is also available in English.",
    action: "Switch to English",
    dismiss: "Dismiss",
  },
};

export type Dictionary = typeof fr;

const en: Dictionary = {
  siteDescription:
    "Astrophotography portfolio: deep-sky, lunar, solar and planetary. Acquisition details, equipment and processing for each image.",
  nav: {
    main: "Main navigation",
    gallery: "Gallery",
    about: "About",
    planetarium: "Planetarium",
    switchLanguage: "Switch to French",
    switchLanguageShort: "FR",
  },
  logo: "Circumpolar — back to the gallery",
  footer: {
    rights: "All images are protected.",
    madeWith: "Made with",
    github: "GitHub — Circumpolar source code",
    instagram: "Noctyris on Instagram",
    bluesky: "Noctyris on Bluesky",
  },
  admin: {
    dashboard: "Open the dashboard",
    login: "Sign in",
    back: "Back to the gallery",
    logout: "Sign out",
  },
  home: {
    metaTitle: "Gallery",
    heading: "Gallery",
    empty: "No images yet.",
    loadingGallery: "Loading the gallery…",
    loadingPhoto: "Loading the photo…",
    loadingDashboard: "Loading the dashboard…",
  },
  controls: {
    filters: "Filters",
    refine: "Refine",
    sort: "Sort",
    sortBy: "Sort by",
    sortOrder: "Sort order",
    order: "Order",
    descending: "Descending",
    descendingShort: "Desc.",
    ascending: "Ascending",
    ascendingShort: "Asc.",
    sortDescending: "Sort in descending order",
    sortAscending: "Sort in ascending order",
    group: "Group",
    groupBy: "Group by",
    updating: "Updating the gallery",
    date: "Date",
    descendingSummary: "descending",
    ascendingSummary: "ascending",
  },
  sortLabels: {
    capture_date: "Capture date",
    upload_date: "Publication date",
    title: "Title",
    target: "Target",
    target_category: "Category",
    focal_length: "Focal length",
    f_number: "Aperture",
    bortle_class: "Bortle class",
    id: "Reference",
  },
  groupLabels: {
    none: "None",
    target_category: "Category",
    optics: "Optics",
    camera: "Camera",
    location: "Location",
    bortle_class: "Bortle class",
    target: "Target",
  },
  unspecified: "Unspecified",
  imageWord: { one: "image", other: "images" },
  categories: {
    "Ciel profond": "Deep sky",
    Lunaire: "Lunar",
    Solaire: "Solar",
    Planétaire: "Planetary",
    "Système solaire": "Solar system",
    "Open Field": "Open field",
  },
  details: {
    acquisition: "Acquisition",
    totalTime: "Total exposure",
    focalLength: "Focal length",
    aperture: "Aperture",
    equipment: "Equipment",
    optics: "Optics",
    camera: "Camera",
    mount: "Mount",
    accessories: "Accessories",
    processing: "Processing",
    sky: "Location & sky",
    location: "Location",
    bortle: "Bortle class",
    ra: "Right ascension",
    dec: "Declination",
    ref: "Ref.",
    published: "Published on",
  },
  viewer: {
    imageVersion: "Image version",
    image: "Image",
    annotated: "Annotated",
    annotatedAlt: "(annotated)",
    enlarge: "Enlarge image",
    tapToEnlarge: "Tap to enlarge",
    clickToEnlarge: "Click to enlarge",
    unavailable: "Image unavailable",
    loadingImage: "Loading image…",
    zoomedAria: "Zoomed image",
    annotatedVersion: "Annotated version",
    closeZoom: "Close zoom",
    loadingZoom: "Loading zoom…",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    resetZoom: "Reset zoom",
    gestures: "Scroll · pinch · double-click · drag",
    zoomBadge: "Zoom",
  },
  modal: {
    close: "Close",
    viewFullPage: "View full page",
  },
  imagePage: {
    back: "Gallery",
  },
  about: {
    metaTitle: "About",
    metaDescription:
      "Noctyris, amateur astrophotographer. Deep-sky, Moon, Sun, planetary, and the details behind each image.",
    ogTitle: "About — Noctyris",
    ogDescription:
      "I photograph the sky from Morbihan, mostly deep-sky. My gear, how I work and my links.",
    back: "Gallery",
    badge: "Amateur astrophotography",
    name: "Noctyris",
    chipOptics: "Newton 150/750",
    chipLocation: "Morbihan",
    chipSpecialty: "Deep-sky & planetary",
    whyTitle: "Why this site",
    whyParagraphs: [
      "As long as I photograph the sky, I might as well share it with everyone.",
      "On top of that, this site combines useful notes with a portfolio.",
    ],
    workTitle: "How I work",
    steps: [
      {
        title: "In the field",
        text: "Aligning and taking many frames to reduce read noise and collect enough signal to stretch the images",
      },
      {
        title: "Processing",
        text: "Siril for deep-sky, AutoStakkert! and Registax for the Moon, Sun and planets, then GIMP for the finishing touches",
      },
      {
        title: "The notes",
        text: "Equipment, filters, exposures, conditions...",
      },
    ],
    softwareTitle: "Software",
    gearTitle: "The gear",
    gear: [
      { label: "Main optics", value: "Perl Bellatrix Newton 150/750" },
      { label: "Mount", value: "Motorised SynScan EQ3" },
      { label: "Cameras", value: "Dedicated cameras such as ZWO ASI" },
      { label: "Accessories", value: "2× Barlow, ×0.5 focal reducer, filters" },
    ],
    findTitle: "Find me",
    code: "View the site's code",
  },
  errors: {
    notFoundCode: "Error 404",
    notFoundTitle: "Page not found",
    notFoundText:
      "This page does not exist or has moved. The images are still in the gallery.",
    backToGallery: "Back to the gallery",
    errorCode: "Something went wrong",
    errorTitle: "The sky is momentarily overcast",
    errorText: "The page could not be loaded. You can try again or go back to the gallery.",
    retry: "Try again",
  },
  planetarium: {
    metaTitle: "Planetarium",
    metaDescription:
      "Mosaic of personal images: each photo sits in the sky at its position and scale.",
    heading: "Planetarium",
    categoriesLabel: "Displayed categories",
    placedOne: "image placed",
    placedMany: "images placed",
    emptySelection: "No image with coordinates for this selection.",
    emptyHint: "Add coordinates (RA / Dec) to images to place them in the sky.",
    selectCategory: "Select at least one category.",
    searchLabel: "Search images",
    searchPlaceholder: "Search…",
    noSearchResults: "No image matches this search.",
    mosaicAria: "Sky mosaic with photos placed at their coordinates.",
    dragHint: "Drag to explore · scroll to zoom · click an image to open it",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    resetView: "Reset view",
    showCrosshair: "Show crosshair",
    hideCrosshair: "Hide crosshair",
    viewPhoto: "View photo",
    objectList: "Images placed in the sky",
    loading: "Loading the planetarium…",
    unavailable: "Image unavailable",
  },
  languageBanner: {
    text: "This site is also available in English.",
    action: "Switch to English",
    dismiss: "Dismiss",
  },
};

const dictionaries: Record<Locale, Dictionary> = { fr, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

export function localePath(locale: Locale, pathname = "/"): string {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (locale === "fr") return path;
  return path === "/" ? "/en" : `/en${path}`;
}

export function localizedPagePath(locale: Locale, pathname = "/"): string {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const isLocalized =
    path === "/" ||
    path === "/planetarium" ||
    path === "/about" ||
    path.startsWith("/image/");
  return localePath(locale, isLocalized ? path : "/");
}

export function splitLocalePath(pathname: string): { locale: Locale; path: string } {
  if (pathname === "/en") return { locale: "en", path: "/" };
  if (pathname.startsWith("/en/")) return { locale: "en", path: pathname.slice(3) || "/" };
  return { locale: "fr", path: pathname || "/" };
}

export function categoryLabel(category: string, locale: Locale): string {
  return getDictionary(locale).categories[category] ?? category;
}

export type ShowcasePhoto = {
  id: string;
  src: string;
  alt: string;
  title: string;
  circle: string;
  photographer: string;
  dateLabel: string;
  aspect: "landscape" | "portrait";
  resolution: string;
  fileSize: string;
  customOrder: number;
  recentOrder: number;
};

export const SHOWCASE_PHOTOS: ShowcasePhoto[] = [
  {
    id: "golden-coast",
    src: "/images/showcase/golden-coast.webp",
    alt: "Four friends walking along a warm golden-hour coastal bluff overlooking calm water",
    title: "Evening bluff walk",
    circle: "Coastal Weekend",
    photographer: "Maya",
    dateLabel: "May 18",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "4.6 MB",
    customOrder: 0,
    recentOrder: 2,
  },
  {
    id: "sunday-table",
    src: "/images/showcase/sunday-table.webp",
    alt: "Sunlit outdoor linen table set with ceramic plates, terracotta napkins, olive branches, and friends sharing bread",
    title: "Bread on the long table",
    circle: "Sunday Dinners",
    photographer: "Raza",
    dateLabel: "May 24",
    aspect: "portrait",
    resolution: "3024 × 4032",
    fileSize: "5.1 MB",
    customOrder: 1,
    recentOrder: 0,
  },
  {
    id: "rooftop-dusk",
    src: "/images/showcase/rooftop-dusk.webp",
    alt: "Five friends laughing around a stone rooftop terrace table at golden dusk overlooking misty hills",
    title: "Last light on the roof",
    circle: "Late Summer",
    photographer: "Samir",
    dateLabel: "May 12",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "4.8 MB",
    customOrder: 2,
    recentOrder: 3,
  },
  {
    id: "open-album",
    src: "/images/showcase/open-album.webp",
    alt: "Morning light across an ivory linen table with a ceramic coffee cup, olive sprig, and open cloth photo album",
    title: "Prints from the roll",
    circle: "Sunday Dinners",
    photographer: "Maya",
    dateLabel: "May 15",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "3.9 MB",
    customOrder: 3,
    recentOrder: 1,
  },
  {
    id: "hillside-picnic",
    src: "/images/showcase/hillside-picnic.webp",
    alt: "Three friends relaxing on a cream woven picnic blanket across an olive hillside meadow with oranges and a camera bag",
    title: "Oranges on the hill",
    circle: "Late Summer",
    photographer: "Nadia",
    dateLabel: "May 09",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "4.4 MB",
    customOrder: 4,
    recentOrder: 4,
  },
];

export type ShowcaseCircle = {
  id: string;
  name: string;
  role: "Owned" | "Joined";
  members: number;
  memories: number;
  coverIds: string[];
  updated: string;
};

export const SHOWCASE_CIRCLES: ShowcaseCircle[] = [
  {
    id: "coastal-weekend",
    name: "Coastal Weekend",
    role: "Owned",
    members: 5,
    memories: 24,
    coverIds: ["golden-coast", "hillside-picnic"],
    updated: "Updated 2h ago",
  },
  {
    id: "sunday-dinners",
    name: "Sunday Dinners",
    role: "Joined",
    members: 4,
    memories: 18,
    coverIds: ["sunday-table", "open-album"],
    updated: "Updated yesterday",
  },
  {
    id: "late-summer",
    name: "Late Summer",
    role: "Owned",
    members: 6,
    memories: 31,
    coverIds: ["rooftop-dusk", "hillside-picnic"],
    updated: "Updated May 12",
  },
];

export const SHOWCASE_ACTIVITY = [
  {
    id: "a1",
    actor: "Raza",
    action: "uploaded a photo to",
    circle: "Sunday Dinners",
    when: "14 min ago",
  },
  {
    id: "a2",
    actor: "Maya",
    action: "uploaded a photo to",
    circle: "Coastal Weekend",
    when: "2 hrs ago",
  },
  {
    id: "a3",
    actor: "Samir",
    action: "joined",
    circle: "Late Summer",
    when: "Yesterday",
  },
];

export function getShowcasePhoto(id: string): ShowcasePhoto {
  return SHOWCASE_PHOTOS.find((photo) => photo.id === id) ?? SHOWCASE_PHOTOS[0];
}

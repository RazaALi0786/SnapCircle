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
    id: "sea-bluff-friends",
    src: "/images/showcase/sea-bluff-friends.webp",
    alt: "Eight friends sitting with arms around each other overlooking the sea and cable cars",
    title: "Overlooking the bay",
    circle: "Coastal Weekend",
    photographer: "Butool",
    dateLabel: "May 18",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "4.6 MB",
    customOrder: 0,
    recentOrder: 2,
  },
  {
    id: "morning-coffee",
    src: "/images/showcase/morning-coffee.webp",
    alt: "Overhead view of friends holding two warm lattes and an iced coffee on a wooden table",
    title: "First round of coffee",
    circle: "Sunday Mornings",
    photographer: "Raza",
    dateLabel: "May 24",
    aspect: "portrait",
    resolution: "3024 × 4032",
    fileSize: "4.1 MB",
    customOrder: 1,
    recentOrder: 0,
  },
  {
    id: "sunset-ridge",
    src: "/images/showcase/sunset-ridge.webp",
    alt: "Four friends standing shoulder to shoulder watching a golden sunset over distant hills",
    title: "Golden hour on the ridge",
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
    id: "evening-table",
    src: "/images/showcase/evening-table.webp",
    alt: "Friends talking and laughing around an outdoor dinner table beneath warm string lights",
    title: "Dinner under the lights",
    circle: "Sunday Mornings",
    photographer: "Butool",
    dateLabel: "May 15",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "3.9 MB",
    customOrder: 3,
    recentOrder: 1,
  },
  {
    id: "misty-sunrise",
    src: "/images/showcase/misty-sunrise.webp",
    alt: "Six friends silhouetted against a warm misty mountain sunrise with raised hands",
    title: "Early climb together",
    circle: "Late Summer",
    photographer: "Nadia",
    dateLabel: "May 09",
    aspect: "landscape",
    resolution: "4032 × 3024",
    fileSize: "3.4 MB",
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
    coverIds: ["sea-bluff-friends", "misty-sunrise"],
    updated: "Updated 2h ago",
  },
  {
    id: "sunday-mornings",
    name: "Sunday Mornings",
    role: "Joined",
    members: 4,
    memories: 18,
    coverIds: ["morning-coffee", "evening-table"],
    updated: "Updated yesterday",
  },
  {
    id: "late-summer",
    name: "Late Summer",
    role: "Owned",
    members: 6,
    memories: 31,
    coverIds: ["sunset-ridge", "misty-sunrise"],
    updated: "Updated May 12",
  },
];

export const SHOWCASE_ACTIVITY = [
  {
    id: "a1",
    actor: "Raza",
    action: "uploaded a photo to",
    circle: "Sunday Mornings",
    when: "14 min ago",
  },
  {
    id: "a2",
    actor: "Butool",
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

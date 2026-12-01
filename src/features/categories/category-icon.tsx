import { Image } from "react-native";

const uncategorizedIcon = require("./assets/uncategorized.png");

export const categoryIcons = {
  bag: { label: "Shopping bag", source: require("./assets/bag.png") },
  home: { label: "Home", source: require("./assets/home.png") },
  food: { label: "Fork and knife", source: require("./assets/food.png") },
  wifi: { label: "Wi-Fi", source: require("./assets/wifi.png") },
  phone: { label: "Phone", source: require("./assets/phone.png") },
  music: { label: "Music", source: require("./assets/music.png") },
  dumbbell: { label: "Dumbbell", source: require("./assets/dumbbell.png") },
  shield: { label: "Shield", source: require("./assets/shield.png") },
  heart: { label: "Heart", source: require("./assets/heart.png") },
  car: { label: "Car", source: require("./assets/car.png") },
  bus: { label: "Bus", source: require("./assets/bus.png") },
  plane: { label: "Plane", source: require("./assets/plane.png") },
  book: { label: "Book", source: require("./assets/book.png") },
  briefcase: { label: "Briefcase", source: require("./assets/briefcase.png") },
  wallet: { label: "Wallet", source: require("./assets/wallet.png") },
  gift: { label: "Gift", source: require("./assets/gift.png") },
  film: { label: "Film", source: require("./assets/film.png") },
  paw: { label: "Paw", source: require("./assets/paw.png") },
  lightbulb: { label: "Light bulb", source: require("./assets/lightbulb.png") },
  repeat: { label: "Repeat", source: require("./assets/repeat.png") },
  transfer: {
    label: "Transfer arrows",
    source: require("./assets/transfer.png"),
  },
  tag: { label: "Tag", source: require("./assets/tag.png") },
  leaf: { label: "Leaf", source: require("./assets/leaf.png") },
  cup: { label: "Cup", source: require("./assets/cup.png") },
} as const;

export type CategoryIconName = keyof typeof categoryIcons;

export const categoryIconNames = Object.keys(
  categoryIcons,
) as CategoryIconName[];

export function CategoryIcon({
  icon,
  size = 20,
}: {
  icon?: CategoryIconName;
  size?: number;
}) {
  const source = icon ? categoryIcons[icon].source : uncategorizedIcon;
  return (
    <Image
      accessible={false}
      source={source}
      style={{ width: size, height: size }}
    />
  );
}

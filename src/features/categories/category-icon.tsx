import Svg, { Path } from "react-native-svg";

import colors from "../../shared/ui/colors.json";
import { categoryIconPaths } from "./category-icon-paths";

export const categoryIcons = {
  bag: { label: "Shopping bag" },
  home: { label: "Home" },
  food: { label: "Fork and knife" },
  wifi: { label: "Wi-Fi" },
  phone: { label: "Phone" },
  music: { label: "Music" },
  dumbbell: { label: "Dumbbell" },
  shield: { label: "Shield" },
  heart: { label: "Heart" },
  car: { label: "Car" },
  bus: { label: "Bus" },
  plane: { label: "Plane" },
  book: { label: "Book" },
  briefcase: { label: "Briefcase" },
  wallet: { label: "Wallet" },
  gift: { label: "Gift" },
  film: { label: "Film" },
  paw: { label: "Paw" },
  lightbulb: { label: "Light bulb" },
  repeat: { label: "Repeat" },
  transfer: { label: "Transfer arrows" },
  tag: { label: "Tag" },
  leaf: { label: "Leaf" },
  cup: { label: "Cup" },
} as const;

export type CategoryIconName = keyof typeof categoryIcons;

export const categoryIconNames = Object.keys(
  categoryIcons,
) as CategoryIconName[];

export function CategoryIcon({
  icon,
  size = 20,
  color = colors.forest,
}: {
  icon?: CategoryIconName;
  size?: number;
  color?: string;
}) {
  return (
    <Svg accessible={false} width={size} height={size} viewBox="0 0 72 72">
      <Path
        d={categoryIconPaths[icon ?? "uncategorized"]}
        fill={color}
        transform="translate(0 72) scale(0.025 -0.025)"
      />
    </Svg>
  );
}

import { useState } from "react";
import { DishImage, FoodMark, Modal } from "../../../components/common/ui";
import type { Food } from "../../../types";

export function FoodPhoto({ food }: { food: Food }) {
  const [src, setSrc] = useState<string | null>(null);
  return <>
    <FoodMark food={food} onZoom={setSrc} />
    {src && (
      <Modal title={food.name} onClose={() => setSrc(null)} wide>
        <figure className="dish-photo-viewer">
          <DishImage food={food} src={src} />
        </figure>
      </Modal>
    )}
  </>;
}

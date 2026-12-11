import { useState } from "react";
import { DishImage, FoodMark, Modal } from "../../../components/common/ui";
import { recipePhoto } from "../../../foodImages";
import type { Food } from "../../../types";

export function FoodPhoto({ food }: { food: Food }) {
  const [src, setSrc] = useState<string | null>(null);
  const credit = recipePhoto(food);
  return <>
    <FoodMark food={food} onZoom={setSrc} />
    {src && (
      <Modal title={food.name} onClose={() => setSrc(null)} wide>
        <figure className="dish-photo-viewer">
          <DishImage food={food} src={src} />
          {credit && credit.path === src && <figcaption>
            <a href={credit.source} target="_blank" rel="noreferrer">Nguồn ảnh · {credit.credit}</a>
          </figcaption>}
        </figure>
      </Modal>
    )}
  </>;
}

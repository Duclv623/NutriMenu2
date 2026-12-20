import { useState } from "react";
import { DishImage, FoodMark, Modal } from "../../../components/common/ui";
import { safeUrl } from "../../../utils";
import type { Food } from "../../../types";

export function FoodPhoto({ food }: { food: Food }) {
  const [src, setSrc] = useState<string | null>(null);
  const source = safeUrl(food.imageSourceUrl);
  return <>
    <FoodMark food={food} onZoom={setSrc} />
    {src && (
      <Modal title={food.name} onClose={() => setSrc(null)} wide>
        <figure className="dish-photo-viewer">
          <DishImage food={food} src={src} />
          {source && src === safeUrl(food.image) && <figcaption>
            Ảnh minh họa · <a href={source} target="_blank" rel="noreferrer">{food.imageCredit || "Nguồn ảnh"}</a>
          </figcaption>}
        </figure>
      </Modal>
    )}
  </>;
}

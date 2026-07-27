import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ProductCardProps {
  name: string;
  onAdd: (qty: number) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ name, onAdd }) => {
  const [qty, setQty] = useState<number>(0);

  const inc = () => setQty((q) => Math.min(9999, q + 1));
  const dec = () => setQty((q) => Math.max(0, q - 1));
  const submit = () => {
    if (qty > 0) onAdd(qty);
  };

  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">{name}</h3>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Button variant="secondary" type="button" onClick={dec} aria-label={`Diminuir quantidade de ${name}`}>-</Button>
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          value={qty}
          onChange={(e) => setQty(Math.max(0, Number(e.target.value)))}
          aria-label={`Quantidade de ${name}`}
          className="w-24 text-center"
        />
        <Button variant="secondary" type="button" onClick={inc} aria-label={`Aumentar quantidade de ${name}`}>+</Button>
        <Button onClick={submit} aria-label={`Adicionar ${qty} de ${name}`}>OK</Button>
      </div>
    </div>
  );
};

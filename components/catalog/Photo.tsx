// A catalog photo, or an honest stand-in while it has not been generated yet.
import Image from "next/image";
import { mediaSrc } from "@/lib/catalog/media";

export default function Photo({ k, alt, sizes, className = "", priority = false }: { k: string; alt: string; sizes: string; className?: string; priority?: boolean }) {
  const src = mediaSrc(k);
  return (
    <span className={`photo ${className}`}>
      {src
        ? <Image src={src} alt={alt} fill sizes={sizes} priority={priority} />
        : <span className="photo__pending" role="img" aria-label={`${alt} (photo not yet available)`}><em>Photo pending</em></span>}
    </span>
  );
}

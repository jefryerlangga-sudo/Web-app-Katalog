import React, { useEffect, useState } from 'react';
import { PLACEHOLDER_PRODUCT_IMAGE, resolveProductImage } from '../lib/productImage';

type ProductImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
};

export const ProductImage: React.FC<ProductImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const resolved = resolveProductImage(src, failed);
  const placeholder = resolved.endsWith('/placeholder-product.svg');
  const label = alt.trim();

  return (
    <span
      className={`relative block overflow-hidden ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      title={label || undefined}
    >
      <img
        src={PLACEHOLDER_PRODUCT_IMAGE}
        alt=""
        aria-hidden="true"
        className={`h-full w-full object-contain p-1.5 ${!placeholder && loaded ? 'invisible' : ''}`}
      />
      {!placeholder && (
        <img
          src={resolved}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover ${loaded ? 'opacity-100' : 'opacity-0'}`}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
};

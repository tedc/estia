import Image from 'next/image';

export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <Image
      className="mark"
      src="/icon.svg"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      unoptimized
    />
  );
}

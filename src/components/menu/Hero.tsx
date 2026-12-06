import { useEffect, useState } from 'react';
import { useStore } from '@/store/StoreProvider';

/** Banner principal (gerenciável no painel): logo, título, foto e botão. */
export function Hero() {
  const { catalog } = useStore();
  const [idx, setIdx] = useState(0);
  const banners = catalog?.banners ?? [];
  const s = catalog?.settings;

  useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % banners.length), 6000);
    return () => clearInterval(t);
  }, [banners.length]);

  if (!catalog) {
    return <div className="h-[290px] bg-brand lg:h-[340px]" aria-hidden />;
  }
  const b = banners[idx % Math.max(1, banners.length)];
  const title = b?.title || s?.slogan || s?.name;

  return (
    <section className="relative overflow-hidden bg-brand pb-14 text-white" aria-roledescription="carrossel" aria-label="Destaques">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pl-4 lg:grid-cols-2 lg:gap-10 lg:px-6 lg:pt-6">
        <div className="relative z-10 flex flex-col gap-3 py-2 lg:gap-5">
          <img
            src={s?.logo_url || '/brand/logo.webp'}
            alt={s?.name ?? ''}
            width={150}
            height={155}
            fetchPriority="high"
            className="h-[118px] w-[114px] rounded-[22px] border-[3px] border-accent object-cover lg:h-[200px] lg:w-[194px]"
          />
          <h1 className="font-display text-[22px] font-normal leading-[1.08] sm:text-3xl lg:text-5xl">{title}</h1>
          {b?.subtitle && <p className="hidden text-base text-white/90 sm:block lg:text-lg">{b.subtitle}</p>}
          {b?.cta_label && b.cta_url && (
            <a href={b.cta_url} className="inline-flex h-11 w-fit items-center rounded-xl bg-accent px-4 text-[15px] font-extrabold text-ink lg:h-12 lg:px-6">
              {b.cta_label}
            </a>
          )}
        </div>
        {(b?.image_mobile_url || b?.image_desktop_url) && (
          <picture className="block">
            {b.image_desktop_url && <source media="(min-width: 1024px)" srcSet={b.image_desktop_url} />}
            <img
              src={b.image_mobile_url || b.image_desktop_url || ''}
              alt=""
              fetchPriority="high"
              className="h-[220px] w-[200px] rounded-l-full object-cover sm:w-[280px] lg:h-[400px] lg:w-full lg:rounded-[32px]"
            />
          </picture>
        )}
      </div>
      {banners.length > 1 && (
        <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-2">
          {banners.map((x, i) => (
            <button key={x.id} aria-label={`Destaque ${i + 1}`} aria-current={i === idx} onClick={() => setIdx(i)} className={`h-2.5 rounded-full transition-all ${i === idx ? 'w-6 bg-accent' : 'w-2.5 bg-white/60'}`} />
          ))}
        </div>
      )}
      <div className="checker absolute inset-x-0 bottom-0 h-3" aria-hidden />
    </section>
  );
}

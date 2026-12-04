'use client';

import { useState } from 'react';
import type { FlatProduct } from '@/lib/productsDb';
import { api, ApiError, notify } from '@/app/admin/_lib/api';
import { CATEGORY_KEYS, CATEGORY_LABELS, slugify } from '@/app/admin/_lib/format';
import { Button, Dialog, Input, Kbd, Select, Textarea } from '@/app/admin/_components/ui';
import { ImageDrop, PhotoOptions, usePhotoOpts } from './ImageDrop';
import { GalleryDrop } from './GalleryDrop';
import { todayAR } from '@/lib/pure';

const DESC_MAX = 2000;
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type Form = {
  name: string; id: string; topKey: string; subKey: string; price: string; stock: string;
  description: string; image: string; imageSource: string; gallery: string[]; compareAtPrice: string; saleLabel: string; saleEndsAt: string; published: boolean; featured: boolean;
};
type Errors = Partial<Record<keyof Form, string>>;

function toForm(p: FlatProduct | null, subs: string[]): Form {
  return {
    name: p?.name ?? '',
    id: p?.id ?? '',
    topKey: p?._topKey ?? 'MATES',
    subKey: p?._subKey ?? subs[0] ?? '',
    price: p ? String(p.price) : '',
    stock: p ? String(p.stock) : '',
    description: p?.description ?? '',
    image: p?.image ?? '',
    imageSource: p?.imageSource ?? '',
    gallery: p?.gallery ?? [],
    compareAtPrice: p?.compareAtPrice ? String(p.compareAtPrice) : '',
    saleLabel: p?.saleLabel ?? '',
    saleEndsAt: p?.saleEndsAt?.slice(0, 10) ?? '', // se guarda como "YYYY-MM-DDT23:59:59-03:00"
    published: p ? !p.hidden : true,
    featured: p?.featured ?? false,
  };
}

function validate(f: Form, isNew: boolean, ids: Set<string>): Errors {
  const e: Errors = {};
  if (!f.name.trim()) e.name = 'Poné un nombre.';
  if (isNew) {
    if (!f.id) e.id = 'Poné un identificador.';
    else if (!ID_RE.test(f.id)) e.id = 'Sólo minúsculas, números y guiones (sin espacios ni acentos).';
    else if (ids.has(f.id)) e.id = 'Ya hay un producto con este identificador. Cambialo.';
  }
  if (f.topKey === 'MATES' && !f.subKey) e.subKey = 'Elegí una subcategoría.';
  const price = Number(f.price);
  if (f.price.trim() === '' || !Number.isFinite(price) || price < 0) e.price = 'Poné un precio desde $0.';
  const stock = Number(f.stock);
  if (f.stock.trim() === '' || !Number.isInteger(stock) || stock < 0) e.stock = 'El stock tiene que ser un número entero desde 0.';
  if (f.compareAtPrice.trim() !== '') {
    const before = Number(f.compareAtPrice);
    if (!Number.isFinite(before) || before <= price) e.compareAtPrice = 'Tiene que ser mayor al precio actual (o dejalo vacío).';
  }
  if (f.description.length > DESC_MAX) e.description = `Máximo ${DESC_MAX} caracteres.`;
  return e;
}

export function ProductEditor({
  product, subs, ids, onClose, onSaved,
}: {
  /** null = producto nuevo */
  product: FlatProduct | null;
  subs: string[];
  ids: Set<string>;
  onClose: () => void;
  onSaved: (p: FlatProduct, isNew: boolean) => void;
}) {
  const isNew = product === null;
  const [form, setForm] = useState<Form>(() => toForm(product, subs));
  const [errors, setErrors] = useState<Errors>({});
  const [idTouched, setIdTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const uploading = coverBusy || galleryBusy;
  const [photoOpts, setPhotoOpts] = usePhotoOpts();

  function set<K extends keyof Form>(k: K, v: Form[K]) {
    setForm((f) => {
      const next = { ...f, [k]: v };
      if (k === 'name' && isNew && !idTouched) next.id = slugify(String(v));
      return next;
    });
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  }

  async function save() {
    const e = validate(form, isNew, ids);
    setErrors(e);
    if (Object.keys(e).length) {
      document.querySelector<HTMLElement>('#product-form [aria-invalid="true"]')?.focus();
      return;
    }
    const body = {
      name: form.name.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      description: form.description.trim(),
      image: form.image.trim(),
      imageSource: form.imageSource || null,
      gallery: form.gallery,
      compareAtPrice: form.compareAtPrice.trim() === '' ? null : Number(form.compareAtPrice),
      saleLabel: form.saleLabel.trim(),
      saleEndsAt: form.saleEndsAt,
      _topKey: form.topKey,
      _subKey: form.topKey === 'MATES' ? form.subKey : undefined,
      hidden: !form.published,
      featured: form.featured,
    };
    setSaving(true);
    try {
      const { product: saved } = isNew
        ? await api<{ product: FlatProduct }>('/api/admin/products', { method: 'POST', body: { id: form.id, ...body } })
        : await api<{ product: FlatProduct }>(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: 'PATCH', body });
      onSaved(saved, isNew);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setErrors((x) => ({ ...x, id: err.message }));
      notify.error(err);
    } finally {
      setSaving(false);
    }
  }

  const subOptions = Array.from(new Set([...subs, form.subKey].filter(Boolean)));

  return (
    <Dialog
      open
      side="right"
      onClose={onClose}
      title={isNew ? 'Nuevo producto' : 'Editar producto'}
      description={isNew ? 'Completá los datos y guardá. Podés dejarlo oculto hasta que esté listo.' : product.name}
      footer={
        <>
          <span className="mr-auto hidden sm:inline-flex items-center gap-1 text-[13px] text-muted">
            <Kbd>Ctrl</Kbd> <Kbd>Enter</Kbd> para guardar
          </span>
          <Button onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form="product-form" variant="primary" loading={saving} disabled={uploading}>
            {isNew ? 'Crear producto' : 'Guardar cambios'}
          </Button>
        </>
      }
    >
      <form
        id="product-form"
        noValidate
        className="space-y-5"
        onSubmit={(e) => { e.preventDefault(); if (!uploading && !saving) save(); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (!uploading && !saving) save();
          }
        }}
      >
        <Input label="Nombre" value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} autoFocus={isNew} maxLength={120} />

        {isNew ? (
          <Input
            label="Identificador"
            hint="Se usa en la dirección del producto. Se arma solo con el nombre."
            value={form.id}
            onChange={(e) => { setIdTouched(true); set('id', e.target.value.toLowerCase()); }}
            error={errors.id}
            autoCapitalize="none"
            spellCheck={false}
          />
        ) : (
          <div>
            <p className="text-[13px] font-medium text-ink mb-1.5">Identificador</p>
            <p className="text-sm text-muted break-all">{product.id}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Select label="Categoría" value={form.topKey} onChange={(e) => set('topKey', e.target.value)} className={form.topKey === 'MATES' ? '' : 'col-span-2'}>
            {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
          </Select>
          {form.topKey === 'MATES' && (
            <Select label="Subcategoría" value={form.subKey} onChange={(e) => set('subKey', e.target.value)} error={errors.subKey}>
              {subOptions.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input label="Precio ($)" type="number" inputMode="decimal" min={0} value={form.price} onChange={(e) => set('price', e.target.value)} error={errors.price} />
          <Input label="Stock" type="number" inputMode="numeric" min={0} step={1} value={form.stock} onChange={(e) => set('stock', e.target.value)} error={errors.stock} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Precio antes (oferta)"
            hint="Opcional. Se muestra tachado."
            type="number"
            inputMode="decimal"
            min={0}
            value={form.compareAtPrice}
            onChange={(e) => set('compareAtPrice', e.target.value)}
            error={errors.compareAtPrice}
          />
          <Input
            label="Motivo"
            hint="Ej.: Liquidación"
            placeholder="Oferta"
            maxLength={30}
            value={form.saleLabel}
            onChange={(e) => set('saleLabel', e.target.value)}
            disabled={form.compareAtPrice.trim() === ''}
          />
          <Input
            label="Termina el"
            hint="Opcional. Ese día a la noche vuelve solo al precio de antes."
            type="date"
            min={todayAR()}
            value={form.saleEndsAt}
            onChange={(e) => set('saleEndsAt', e.target.value)}
            disabled={form.compareAtPrice.trim() === ''}
            className="col-span-2"
          />
        </div>

        <div>
          <Textarea
            label="Descripción"
            rows={5}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            error={errors.description}
          />
          <p className={`mt-1 text-right text-[13px] ${form.description.length > DESC_MAX ? 'text-danger' : 'text-muted'}`}>
            {form.description.length} / {DESC_MAX}
          </p>
        </div>

        <PhotoOptions value={photoOpts} onChange={setPhotoOpts} />

        <ImageDrop
          value={form.image}
          source={form.imageSource}
          onChange={(v, source) => { set('image', v); set('imageSource', source ?? ''); }}
          onBusyChange={setCoverBusy}
          topKey={form.topKey}
          subKey={form.topKey === 'MATES' ? form.subKey : undefined}
          productName={form.name}
          error={errors.image}
          opts={photoOpts}
        />

        <GalleryDrop
          value={form.gallery}
          onChange={(v) => setForm((f) => ({ ...f, gallery: v }))}
          onMakeCover={(src) => setForm((f) => ({
            ...f,
            image: src,
            imageSource: '', // el original guardado era de la portada anterior
            // la portada anterior pasa al lugar de la elegida
            gallery: f.image ? f.gallery.map((g) => (g === src ? f.image : g)) : f.gallery.filter((g) => g !== src),
          }))}
          onBusyChange={setGalleryBusy}
          opts={photoOpts}
          meta={{ topKey: form.topKey, subKey: form.topKey === 'MATES' ? form.subKey : undefined, productName: form.name }}
        />

        <fieldset className="space-y-1">
          <legend className="sr-only">Visibilidad</legend>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-dark" checked={form.published} onChange={(e) => set('published', e.target.checked)} />
            <span>
              <span className="block text-sm font-medium text-ink">Publicado en la tienda</span>
              <span className="block text-[13px] text-muted">Si lo destildás, queda oculto para los clientes.</span>
            </span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-dark" checked={form.featured} onChange={(e) => set('featured', e.target.checked)} />
            <span>
              <span className="block text-sm font-medium text-ink">Destacado</span>
              <span className="block text-[13px] text-muted">Aparece en la sección Destacados de la home.</span>
            </span>
          </label>
        </fieldset>
      </form>
    </Dialog>
  );
}

import { deleteEntity, saveEntity } from '@/app/admin/actions';
import ImageField from './ImageField';

export type FieldDef = {
  name: string; label: string;
  type?: 'text' | 'textarea' | 'number' | 'checkbox' | 'select' | 'image' | 'datetime-local';
  options?: (string | { value: string; label: string })[]; required?: boolean; step?: string; hint?: string;
};
export type Row = Record<string, unknown> & { id: string };

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2';

export function FieldInput({ field, value }: { field: FieldDef; value?: unknown }) {
  const v = value == null ? '' : String(value);
  if (field.type === 'image') return <ImageField name={field.name} label={field.label} defaultValue={v} />;
  if (field.type === 'checkbox') {
    return (
      <label className="flex items-center gap-2 text-sm pt-6">
        <input type="checkbox" name={field.name} defaultChecked={value === true || value === 'true'} className="h-4 w-4" />
        {field.label}
      </label>
    );
  }
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{field.label}{field.required ? ' *' : ''}</span>
      {field.type === 'textarea' ? (
        <textarea name={field.name} defaultValue={v} rows={3} required={field.required} className={inputCls} />
      ) : field.type === 'select' ? (
        <select name={field.name} defaultValue={v} className={inputCls}>
          {field.options?.map((o) => typeof o === 'string'
            ? <option key={o} value={o}>{o}</option>
            : <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input name={field.name} type={field.type ?? 'text'} step={field.step} defaultValue={v} required={field.required} className={inputCls} />
      )}
      {field.hint && <span className="mt-1 block text-xs text-neutral-500">{field.hint}</span>}
    </label>
  );
}

export function EntityForm({ entity, backTo, fields, row, submitLabel }: {
  entity: string; backTo: string; fields: FieldDef[]; row?: Row; submitLabel: string;
}) {
  return (
    <form action={saveEntity.bind(null, entity, backTo)} className="grid gap-4 sm:grid-cols-2">
      {row && <input type="hidden" name="id" value={row.id} />}
      {fields.map((f) => <FieldInput key={f.name} field={f} value={row?.[f.name]} />)}
      <div className="sm:col-span-2">
        <button className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-700">{submitLabel}</button>
      </div>
    </form>
  );
}

/** List + create + edit/delete for one CMS entity. No dead buttons: every control posts to a server action. */
export default function EntityManager({ title, entity, backTo, fields, rows, summary }: {
  title: string; entity: string; backTo: string; fields: FieldDef[]; rows: Row[];
  summary: (row: Row) => string;
}) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">{title} <span className="text-sm font-normal text-neutral-500">({rows.length})</span></h2>
      {rows.length === 0 && <p className="mt-3 text-sm text-neutral-500">Nothing here yet — add the first entry below.</p>}
      <div className="mt-4 space-y-3">
        {rows.map((row) => (
          <details key={row.id} className="rounded-lg border border-neutral-200 p-4">
            <summary className="cursor-pointer font-medium">{summary(row)}</summary>
            <div className="mt-4"><EntityForm entity={entity} backTo={backTo} fields={fields} row={row} submitLabel="Save changes" /></div>
            <form action={deleteEntity.bind(null, entity, backTo)} className="mt-3">
              <input type="hidden" name="id" value={row.id} />
              <button className="rounded border border-red-300 px-4 py-2 text-sm text-red-700 hover:bg-red-50">Delete</button>
            </form>
          </details>
        ))}
      </div>
      <details className="mt-5 rounded-lg border border-dashed border-neutral-300 p-4">
        <summary className="cursor-pointer font-medium text-neutral-700">+ Add new</summary>
        <div className="mt-4"><EntityForm entity={entity} backTo={backTo} fields={fields} submitLabel="Create" /></div>
      </details>
    </section>
  );
}

export function Flash({ searchParams }: { searchParams: { saved?: string; error?: string } }) {
  return (
    <>
      {searchParams.saved && <p role="status" className="mb-5 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">Saved. The public website now reflects this change.</p>}
      {searchParams.error && <p role="alert" className="mb-5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{searchParams.error}</p>}
    </>
  );
}

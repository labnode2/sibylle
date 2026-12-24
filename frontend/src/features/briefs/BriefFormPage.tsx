// Writing a brief (« Nouvelle brève », from « Articles »): its own header (close, title, role),
// the presentation among three, the image, the title, the subtitle and the text, then a preview
// of the brief as la une shows it, when it comes out (now, at a chosen time, or kept as a draft
// that its author alone sees), and the button kept at the bottom of the screen. Journalists and the editor write briefs; a reader who reaches the page goes back to la une. The same form
// edits a brief (« Modifier » on its page): only what changed is sent; once published, it no
// longer offers when.
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';

import { formatNumber, parisDayAt, parisInputToIso, toParisInput } from '../../i18n';
import { Button, Chip, Field, Icon, Segmented } from '../../ui/components';
import { toast } from '../../ui/Toaster';
import { useFormErrors } from '../forms';
import { useOrg } from '../orgs/api';
import { useUpload } from '../pronos/api';
import formStyles from '../pronos/pronos.module.css';
import {
  LAYOUTS,
  useBrief,
  useCreateBrief,
  useEditBrief,
  type Brief,
  type BriefIn,
  type BriefLayout,
  type BriefPatch,
  type BriefState,
} from './api';
import { BriefStory } from './BriefStory';
import styles from './briefs.module.css';

const TITLE_MAX = 120;
const SUBTITLE_MAX = 200;
const DESCRIPTION_MAX = 2000;

type Role = 'reader' | 'journalist' | 'editor';

/** What the form holds, as typed. */
type Values = {
  layout: BriefLayout;
  imageId: string | null;
  title: string;
  subtitle: string;
  description: string;
  state: BriefState;
  /** When it comes out, kept while another choice is made. */
  publishAt: string;
};

/** Tomorrow at 9:00, Paris time: a sensible time to come out. */
const defaultTime = () => parisDayAt(1, 9);

const blank = (): Values => ({
  layout: 'top',
  imageId: null,
  title: '',
  subtitle: '',
  description: '',
  state: 'published',
  publishAt: defaultTime(),
});

const valuesOf = (brief: Brief): Values => ({
  layout: brief.layout,
  imageId: brief.image_id ?? null,
  title: brief.title,
  subtitle: brief.subtitle ?? '',
  description: brief.description ?? '',
  state: brief.state,
  publishAt: brief.publish_at ? toParisInput(new Date(brief.publish_at)) : defaultTime(),
});

const bodyOf = (values: Values): BriefIn => ({
  title: values.title.trim(),
  subtitle: values.subtitle.trim() || null,
  description: values.description.trim() || null,
  image_id: values.imageId,
  layout: values.layout,
  state: values.state,
  publish_at: values.state === 'scheduled' ? parisInputToIso(values.publishAt) : null,
});

function changesOf(before: Values, after: Values): BriefPatch {
  const old = bodyOf(before);
  const now = bodyOf(after);
  return Object.fromEntries(
    (Object.keys(now) as (keyof BriefIn)[])
      .filter((key) => now[key] !== old[key])
      .map((key) => [key, now[key]]),
  );
}

/** A small drawing of each presentation: the image in indigo, the lines of text in ink. */
function LayoutSketch({ layout }: { layout: BriefLayout }) {
  return (
    <span className={`${styles.sketch} ${styles[`sketch_${layout}`]}`} aria-hidden="true">
      <span className={styles.sketchImage} />
      <span className={styles.sketchLines}>
        <span />
        <span />
        <span />
      </span>
    </span>
  );
}

function BriefForm({
  orgId,
  role,
  author,
  mine = true,
  brief,
}: {
  orgId: string;
  role: Role;
  author: string;
  /** Whether the reader is its author. */
  mine?: boolean;
  /** The brief to edit; a new one without it. */
  brief?: Brief;
}) {
  const { t } = useTranslation('briefs');
  const navigate = useNavigate();
  const create = useCreateBrief(orgId);
  const edit = useEditBrief(orgId, brief?.id ?? '');
  const save = brief ? edit : create;
  const upload = useUpload(orgId);
  const errors = useFormErrors(save.error);
  const uploadErrors = useFormErrors(upload.error);
  const id = useId();

  const [initial] = useState(() => (brief ? valuesOf(brief) : blank()));
  const [values, setValues] = useState(initial);
  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const changes = brief ? changesOf(initial, values) : {};
  const state = values.state;
  // Another writer cannot take a scheduled brief for a draft: only its author would see it.
  const states: BriefState[] =
    brief?.state === 'published'
      ? []
      : ['published', 'scheduled', ...(mine ? (['draft'] as const) : [])];
  const changedState = !brief || brief.state !== state;
  const unchanged = Boolean(brief) && Object.keys(changes).length === 0;
  const briefPath = brief ? `/o/${orgId}/breves/${brief.id}` : '';
  const imageUrl = values.imageId ? `/api/orgs/${orgId}/uploads/${values.imageId}` : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (brief) {
      edit.mutate(changes, {
        onSuccess: () => {
          toast.success(t(changedState ? `toast.${state}` : 'toast.edited'));
          void navigate(briefPath);
        },
      });
      return;
    }
    create.mutate(bodyOf(values), {
      onSuccess: (created) => {
        toast.success(t(`toast.${state}`));
        void navigate(`/o/${orgId}/breves/${created.id}`);
      },
    });
  };

  const counter = (field: string, length: number, max: number) => (
    <span id={`${id}-${field}-count`} className={formStyles.counter}>
      {t('form.counter', { length: formatNumber(length), max: formatNumber(max) })}
    </span>
  );
  const fieldError = (field: string) =>
    errors.field(field) && (
      <span role="alert" className={formStyles.alert}>
        {errors.field(field)}
      </span>
    );

  return (
    <form className={formStyles.form} onSubmit={submit} noValidate>
      <header className={formStyles.formHead}>
        <Link
          to={brief ? briefPath : `/o/${orgId}/pronos?type=breves`}
          className={formStyles.close}
          aria-label={t(brief ? 'form.closeEdit' : 'form.close')}
        >
          <Icon name="cross" size={24} />
        </Link>
        <h1 className={formStyles.formTitle}>{t(brief ? 'form.titleEdit' : 'form.title')}</h1>
        <Chip variant="ink">{t(`pronos:create.role.${role}`)}</Chip>
      </header>

      <fieldset className={formStyles.fieldset}>
        <legend>{t('form.layout')}</legend>
        <div className={styles.layouts}>
          {LAYOUTS.map((layout) => (
            <label key={layout} className={styles.layoutChoice}>
              <input
                type="radio"
                name={`${id}-layout`}
                value={layout}
                checked={values.layout === layout}
                onChange={() => set('layout', layout)}
                className={styles.layoutInput}
                aria-describedby={`${id}-${layout}-hint`}
              />
              <LayoutSketch layout={layout} />
              <span className={styles.layoutName}>{t(`layout.${layout}`)}</span>
              <span id={`${id}-${layout}-hint`} className={styles.layoutHint}>
                {t(`layout.${layout}Hint`)}
              </span>
            </label>
          ))}
        </div>
        {fieldError('layout')}
      </fieldset>

      <div className={formStyles.fieldset}>
        <Field
          label={t('form.image')}
          hint={t('form.imageHint')}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload.mutate(file, { onSuccess: (image) => set('imageId', image.id) });
          }}
          error={uploadErrors.message ?? errors.field('image_id')}
        />
        {upload.isPending && <p role="status">{t('form.uploading')}</p>}
        {values.imageId && (
          <Button variant="link" onClick={() => set('imageId', null)}>
            {t('form.imageRemove')}
          </Button>
        )}
      </div>

      <div className={formStyles.fieldset}>
        <label htmlFor={`${id}-title`} className={formStyles.label}>
          {t('form.headline')}
        </label>
        <textarea
          id={`${id}-title`}
          className={`${formStyles.textarea} ${formStyles.questionInput}`}
          rows={2}
          value={values.title}
          maxLength={TITLE_MAX}
          placeholder={t('form.headlinePlaceholder')}
          onChange={(event) => set('title', event.target.value.replace(/\n/g, ' '))}
          aria-invalid={errors.field('title') ? true : undefined}
          aria-describedby={`${id}-title-count`}
          required
        />
        {counter('title', values.title.length, TITLE_MAX)}
        {fieldError('title')}
      </div>

      <div className={formStyles.fieldset}>
        <label htmlFor={`${id}-subtitle`} className={formStyles.label}>
          {t('form.subtitle')}
        </label>
        <textarea
          id={`${id}-subtitle`}
          className={formStyles.textarea}
          rows={2}
          value={values.subtitle}
          maxLength={SUBTITLE_MAX}
          placeholder={t('form.subtitlePlaceholder')}
          onChange={(event) => set('subtitle', event.target.value.replace(/\n/g, ' '))}
          aria-invalid={errors.field('subtitle') ? true : undefined}
          aria-describedby={`${id}-subtitle-count`}
        />
        {counter('subtitle', values.subtitle.length, SUBTITLE_MAX)}
        {fieldError('subtitle')}
      </div>

      <div className={formStyles.fieldset}>
        <label htmlFor={`${id}-description`} className={formStyles.label}>
          {t('form.description')}
        </label>
        <textarea
          id={`${id}-description`}
          className={`${formStyles.textarea} ${formStyles.descriptionInput}`}
          rows={5}
          value={values.description}
          maxLength={DESCRIPTION_MAX}
          placeholder={t('form.descriptionPlaceholder')}
          onChange={(event) => set('description', event.target.value)}
          aria-invalid={errors.field('description') ? true : undefined}
          aria-describedby={`${id}-description-count`}
        />
        {counter('description', values.description.length, DESCRIPTION_MAX)}
        {fieldError('description')}
      </div>

      <section className={styles.preview} aria-labelledby={`${id}-preview`}>
        <h2 id={`${id}-preview`} className={styles.previewTitle}>
          {t('form.preview')}
        </h2>
        <BriefStory
          size="card"
          heading="h3"
          kicker={t('kicker', { author: author.toUpperCase() })}
          brief={{
            title: values.title.trim() || t('form.previewTitle'),
            subtitle: values.subtitle.trim() || null,
            description: values.description.trim() || null,
            layout: values.layout,
            image_url: imageUrl,
          }}
        />
      </section>

      {states.length > 0 && (
        <div className={formStyles.fieldset}>
          <span className={formStyles.label}>{t('form.when')}</span>
          <Segmented
            label={t('form.when')}
            mode="radio"
            value={state}
            onChange={(value) => set('state', value)}
            options={states.map((value) => ({ value, label: t(`form.whenOption.${value}`) }))}
          />
          {state === 'scheduled' && (
            <Field
              label={t('form.publishAt')}
              hint={t('form.publishAtHint')}
              type="datetime-local"
              value={values.publishAt}
              min={toParisInput(new Date())}
              onChange={(event) => set('publishAt', event.target.value)}
              error={errors.field('publish_at')}
              required
            />
          )}
        </div>
      )}

      {errors.message && (
        <p role="alert" className={formStyles.alert}>
          {errors.message}
        </p>
      )}
      <footer className={formStyles.formFoot}>
        <Button type="submit" block disabled={save.isPending || upload.isPending || unchanged}>
          {t(changedState ? `form.submit.${state}` : 'form.submitEdit')}
        </Button>
        {states.length > 0 && <p className={formStyles.note}>{t(`form.foot.${state}`)}</p>}
      </footer>
    </form>
  );
}

export function CreateBriefPage() {
  const { t } = useTranslation('briefs');
  const { orgId = '' } = useParams();
  const org = useOrg(orgId);
  if (!org.data) return <p role="status">{t('common:shell.loading')}</p>;
  const me = org.data.my_membership;
  if (me.role === 'reader') return <Navigate to={`/o/${orgId}`} replace />;
  return <BriefForm orgId={orgId} role={me.role} author={me.pseudo} />;
}

/** « Modifier » on a brief's page. */
export function EditBriefPage() {
  const { t } = useTranslation('briefs');
  const { orgId = '', briefId = '' } = useParams();
  const org = useOrg(orgId);
  const brief = useBrief(orgId, briefId);
  if (!org.data || !brief.data) return <p role="status">{t('common:shell.loading')}</p>;
  if (!brief.data.can_edit) return <Navigate to={`/o/${orgId}/breves/${briefId}`} replace />;
  return (
    <BriefForm
      key={brief.data.id}
      orgId={orgId}
      role={org.data.my_membership.role}
      author={brief.data.created_by.pseudo}
      mine={brief.data.created_by.id === org.data.my_membership.id}
      brief={brief.data}
    />
  );
}

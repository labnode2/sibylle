// A brief's page: the brief in its presentation, its whole text, when it was published, and for
// the newsroom « Modifier » and « Supprimer la brève » (after a confirmation, it leaves la une and
// the list for everyone, its discussion and reactions with it). Under it, its reactions, as under a
// prono (any emoji, research.md J21). Beside it on a computer, under it on a phone,
// its discussion, laid out as a prono's: messages, « J'aime », tags; opening the page reads its
// notifications. A brief not published yet shows « BROUILLON » or « PROGRAMMÉE », and « Publier
// maintenant »; neither discussion nor reactions until it is out. The way back leads to the page that opened it: la une, or « Articles ».
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';

import { ApiError } from '../../api/client';
import { formatDate } from '../../i18n';
import { Button, ButtonLink, TopBar } from '../../ui/components';
import { toast } from '../../ui/Toaster';
import { useFormErrors } from '../forms';
import { useReadBrief } from '../notifications/api';
import { useOrg } from '../orgs/api';
import { Discussion } from '../pronos/Discussion';
import pronoStyles from '../pronos/pronos.module.css';
import { BriefReactions } from '../pronos/ReactionBar';
import { useBrief, useDeleteBrief, useEditBrief, type Brief } from './api';
import { BriefStory, BriefTag } from './BriefStory';
import styles from './briefs.module.css';

/** « Articles », where the brief is listed: under « Programmées » while it waits. */
const LIST = (orgId: string, brief?: Brief) =>
  `/o/${orgId}/pronos?type=breves${brief?.state === 'scheduled' ? '&filtre=programmees' : ''}`;

function DeleteBrief({ orgId, brief }: { orgId: string; brief: Brief }) {
  const { t } = useTranslation('briefs');
  const navigate = useNavigate();
  const remove = useDeleteBrief(orgId, brief.id);
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="dangerSecondary" onClick={() => setAsking(true)}>
        {t('detail.delete')}
      </Button>
    );
  }
  return (
    <div className={pronoStyles.confirm} role="group" aria-label={t('detail.delete')}>
      <p>{t(brief.state === 'published' ? 'detail.deleteConfirm' : 'detail.deleteUnpublished')}</p>
      <div className={pronoStyles.actions}>
        <Button variant="secondary" onClick={() => setAsking(false)}>
          {t('detail.deleteBack')}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => void navigate(LIST(orgId, brief), { replace: true }),
            })
          }
        >
          {t('detail.deleteSubmit')}
        </Button>
      </div>
    </div>
  );
}

function PublishNow({ orgId, brief }: { orgId: string; brief: Brief }) {
  const { t } = useTranslation('briefs');
  const publish = useEditBrief(orgId, brief.id);
  const { message } = useFormErrors(publish.error);
  return (
    <>
      <Button
        disabled={publish.isPending}
        onClick={() =>
          publish.mutate(
            { state: 'published' },
            { onSuccess: () => toast.success(t('toast.published')) },
          )
        }
      >
        {t('detail.publishNow')}
      </Button>
      {message && <p role="alert">{message}</p>}
    </>
  );
}

export function BriefPage() {
  const { t } = useTranslation('briefs');
  const { orgId = '', briefId = '' } = useParams();
  const location = useLocation();
  const brief = useBrief(orgId, briefId);
  const me = useOrg(orgId).data?.my_membership;
  useReadBrief(orgId, briefId);
  const from = (location.state as { from?: unknown } | null)?.from;
  const fromUne = from === 'une';
  const back = (
    <TopBar
      back={fromUne ? `/o/${orgId}` : LIST(orgId, brief.data)}
      backLabel={fromUne ? t('detail.back') : t('detail.backList')}
    />
  );

  if (brief.error instanceof ApiError && brief.error.code === 'not_found') {
    return (
      <div className={pronoStyles.page}>
        {back}
        <p>{t('detail.notFound')}</p>
      </div>
    );
  }
  if (!brief.data) return <p role="status">{t('common:shell.loading')}</p>;
  const data = brief.data;
  const isPublished = data.state === 'published';
  const when = formatDate(data.published_at ?? data.publish_at ?? data.updated_at, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className={pronoStyles.page}>
      {back}
      {/* The second column is the discussion's: none before the brief is out. */}
      <div className={isPublished ? pronoStyles.columns : styles.alone}>
        <div className={pronoStyles.page}>
          <BriefStory
            brief={data}
            size="page"
            heading="h1"
            imageAlt={t('image')}
            kicker={t('kicker', { author: data.created_by.pseudo.toUpperCase() })}
          >
            <BriefTag state={data.state} />
            <p className={styles.pageMeta}>{t(`when.${data.state}`, { date: when })}</p>
          </BriefStory>
          {isPublished && <BriefReactions orgId={orgId} briefId={data.id} />}
          {data.can_edit && (
            <div className={pronoStyles.actions}>
              {!isPublished && <PublishNow orgId={orgId} brief={data} />}
              <ButtonLink variant="secondary" to={`/o/${orgId}/breves/${data.id}/modifier`}>
                {t('detail.edit')}
              </ButtonLink>
              <DeleteBrief orgId={orgId} brief={data} />
            </div>
          )}
        </div>
        {isPublished && (
          <div className={pronoStyles.page}>
            {me && (
              <Discussion
                orgId={orgId}
                thread={{ kind: 'brief', id: data.id }}
                count={data.message_count}
                me={me.id}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

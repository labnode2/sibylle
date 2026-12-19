// A brief's page: the brief in its presentation, its whole text, when it was published, and for
// the newsroom « Modifier » and « Supprimer la brève » (after a confirmation, it leaves la une and
// the list for everyone, its discussion and reactions with it). Under it, its reactions, as under a
// prono (any emoji, research.md J21). Beside it on a computer, under it on a phone,
// its discussion, laid out as a prono's: messages, « J'aime », tags; opening the page reads its
// notifications. The way back leads to the page that opened it: la une, or « Articles ».
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';

import { ApiError } from '../../api/client';
import { formatDate } from '../../i18n';
import { Button, ButtonLink, TopBar } from '../../ui/components';
import { useReadBrief } from '../notifications/api';
import { useOrg } from '../orgs/api';
import { Discussion } from '../pronos/Discussion';
import pronoStyles from '../pronos/pronos.module.css';
import { BriefReactions } from '../pronos/ReactionBar';
import { useBrief, useDeleteBrief, type Brief } from './api';
import { BriefStory } from './BriefStory';
import styles from './briefs.module.css';

const LIST = (orgId: string) => `/o/${orgId}/pronos?type=breves`;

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
      <p>{t('detail.deleteConfirm')}</p>
      <div className={pronoStyles.actions}>
        <Button variant="secondary" onClick={() => setAsking(false)}>
          {t('detail.deleteBack')}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => void navigate(LIST(orgId), { replace: true }),
            })
          }
        >
          {t('detail.deleteSubmit')}
        </Button>
      </div>
    </div>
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
      back={fromUne ? `/o/${orgId}` : LIST(orgId)}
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
  const published = formatDate(data.published_at, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className={pronoStyles.page}>
      {back}
      <div className={pronoStyles.columns}>
        <div className={pronoStyles.page}>
          <BriefStory
            brief={data}
            size="page"
            heading="h1"
            imageAlt={t('image')}
            kicker={t('kicker', { author: data.created_by.pseudo.toUpperCase() })}
          >
            <p className={styles.pageMeta}>{t('published', { date: published })}</p>
          </BriefStory>
          <BriefReactions orgId={orgId} briefId={data.id} />
          {data.can_edit && (
            <div className={pronoStyles.actions}>
              <ButtonLink variant="secondary" to={`/o/${orgId}/breves/${data.id}/modifier`}>
                {t('detail.edit')}
              </ButtonLink>
              <DeleteBrief orgId={orgId} brief={data} />
            </div>
          )}
        </div>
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
      </div>
    </div>
  );
}

// « Articles »: first the choice between the newsroom's pronos (by default) and its briefs, then
// for the pronos their states and sections; « Nouveau prono » or « Nouvelle brève » follows the
// choice. New pronos, briefs and bets refresh the list live. The notifications waiting for me
// (counted beside « Articles ») show on « Pronos », on the filters, then on each prono, up to the
// one to open: on the sections of the chosen filter too, and on « › » while they wait on the
// next pages. Five at a time, « ‹ » and « › » beside the filters go from one page to the next.
// The choice and the filter are in the address (`?type=breves`,
// `?filtre=clos`), for the way back from a prono or a brief. The newsroom's writers have two tabs
// over the briefs, « Publiées » and « Programmées » (`?filtre=programmees`); their own drafts,
// tagged « BROUILLON », come before the published ones. On a computer, as la une and the
// press card, two columns: the choice at the left, the pronos' filters and the list at the right.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { formatDate, formatNumber, parisDay } from '../../i18n';
import {
  ButtonLink,
  Card,
  Chip,
  Coins,
  CountBadge,
  countedName,
  Icon,
  Laurel,
  Pager,
  Segmented,
  uiStyles,
} from '../../ui/components';
import { useBriefList, type Brief } from '../briefs/api';
import { BriefTag, useBriefKicker } from '../briefs/BriefStory';
import { useUnread, type UnreadProno } from '../notifications/api';
import { useOrg } from '../orgs/api';
import { usePronoList, useSections, type PronoListItem } from './api';
import styles from './pronos.module.css';

const PAGE_SIZE = 5;

const FILTERS = {
  open: ['scheduled', 'open'],
  closed: ['closed'],
  resolved: ['resolved', 'cancelled'],
} as const;

type Filter = keyof typeof FILTERS;
/** What « Articles » lists: the pronos, or the briefs. */
type Kind = 'pronos' | 'briefs';
/** The writers' tabs over the briefs. */
type BriefTab = 'published' | 'scheduled';

const BRIEF_TABS: BriefTab[] = ['published', 'scheduled'];
const SCHEDULED_PARAM = 'programmees';
// More drafts than anyone keeps; they are listed whole.
const DRAFTS_LIMIT = 100;

// Their names in the address.
const PARAMS: Record<Filter, string> = {
  open: 'ouverts',
  closed: 'clos',
  resolved: 'resolus',
};

const filterOf = (param: string | null): Filter =>
  (Object.keys(PARAMS) as Filter[]).find((filter) => PARAMS[filter] === param) ?? 'open';

const total = (pronos: UnreadProno[]) => pronos.reduce((sum, prono) => sum + prono.unread, 0);

/** The pronos of a filter that notifications wait on. */
function under(filter: Filter, pronos: UnreadProno[]): UnreadProno[] {
  const states: readonly string[] = FILTERS[filter];
  return pronos.filter((prono) => states.includes(prono.state));
}

const shortDate = (value: string) =>
  formatDate(value, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).toUpperCase();

function PronoItem({
  orgId,
  prono,
  unread,
}: {
  orgId: string;
  prono: PronoListItem;
  unread: number;
}) {
  const { t } = useTranslation('pronos');
  const when =
    prono.state === 'scheduled' && prono.opens_at
      ? t('list.opensAt', { date: shortDate(prono.opens_at) })
      : prono.closes_at
        ? t(prono.state === 'open' ? 'list.closesAt' : 'list.closedAt', {
            date: shortDate(prono.closes_at),
          })
        : null;
  return (
    <li>
      <Card as="article">
        <Link to={`/o/${orgId}/pronos/${prono.id}`} className={styles.item}>
          <span className={styles.itemHead}>
            <span className={styles.kicker}>
              {prono.section.name.toUpperCase()} · {t(`state.${prono.state}`)}
            </span>
            <CountBadge count={unread} label={t('common:tabs.unread', { count: unread })} />
          </span>
          <span className={styles.itemTitle}>
            {prono.question}
            {/* While it is open: its bets of then pay in coins, those placed now in laurels. */}
            {prono.state === 'open' && prono.past_season && (
              <span className={styles.pastSeason}>
                <Chip variant="indigo">{t('list.pastSeason')}</Chip>
              </span>
            )}
          </span>
          <span className={styles.meta}>
            {[
              when,
              t('list.bets', { count: prono.bet_count }),
              prono.message_count > 0 && t('list.messages', { count: prono.message_count }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className={styles.meta}>
            {t('list.pot', { pot: formatNumber(prono.pot) })}{' '}
            {prono.pot_in_coins ? <Coins /> : <Laurel />}
          </span>
        </Link>
      </Card>
    </li>
  );
}

/** « VENDREDI 18 DÉCEMBRE », with the year when it is not this one. */
function dayName(value: string): string {
  const thisYear = parisDay(new Date()).slice(0, 4) === parisDay(new Date(value)).slice(0, 4);
  return formatDate(value, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(thisYear ? {} : { year: 'numeric' }),
  }).toUpperCase();
}

/** When a brief came out, or will. */
const briefTime = (brief: Brief) => brief.published_at ?? brief.publish_at ?? brief.updated_at;

/** The briefs of a page by day (Paris time): the day between two rules, then its briefs. */
function BriefDays({ orgId, briefs }: { orgId: string; briefs: Brief[] }) {
  const days: { day: string; briefs: Brief[] }[] = [];
  for (const brief of briefs) {
    const day = parisDay(new Date(briefTime(brief)));
    const last = days.at(-1);
    if (last?.day === day) last.briefs.push(brief);
    else days.push({ day, briefs: [brief] });
  }
  return (
    <div className={styles.days}>
      {days.map((group) => {
        const name = dayName(briefTime(group.briefs[0]!));
        return (
          <section key={group.day} className={styles.day} aria-label={name}>
            <h2 className={styles.dayRule}>{name}</h2>
            <ul className={styles.list}>
              {group.briefs.map((brief) => (
                <BriefItem key={brief.id} orgId={orgId} brief={brief} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** « MES BROUILLONS »: the member's own, before the published briefs. */
function Drafts({ orgId, briefs }: { orgId: string; briefs: Brief[] }) {
  const { t } = useTranslation('pronos');
  const name = t('list.drafts');
  return (
    <section className={styles.day} aria-label={name}>
      <h2 className={styles.dayRule}>{name}</h2>
      <ul className={styles.list}>
        {briefs.map((brief) => (
          <BriefItem key={brief.id} orgId={orgId} brief={brief} />
        ))}
      </ul>
    </section>
  );
}

/** A brief in the list: its thumbnail, who wrote it, at what time (its day heads the group) and
 *  its number of messages, its title and its subtitle; a draft has its tag, and when it was last
 *  changed. */
function BriefItem({ orgId, brief }: { orgId: string; brief: Brief }) {
  const { t } = useTranslation('pronos');
  const kicker = useBriefKicker();
  const draft = brief.state === 'draft';
  const time = draft
    ? t('list.changedAt', { date: shortDate(brief.updated_at) })
    : formatDate(briefTime(brief), { hour: '2-digit', minute: '2-digit' });
  return (
    <li>
      <Card as="article">
        <Link
          to={`/o/${orgId}/breves/${brief.id}`}
          className={`${styles.item} ${brief.image_url ? styles.briefItem : ''}`}
        >
          {brief.image_url && (
            <img src={brief.image_url} alt="" className={styles.briefThumb} loading="lazy" />
          )}
          <span className={styles.briefItemText}>
            <span className={styles.itemHead}>
              <span className={styles.kicker}>{kicker(brief, { time })}</span>
              {draft && <BriefTag state="draft" />}
            </span>
            <span className={styles.itemTitle}>{brief.title}</span>
            {brief.subtitle && <span className={styles.meta}>{brief.subtitle}</span>}
          </span>
        </Link>
      </Card>
    </li>
  );
}

export function PronoListPage() {
  const { t } = useTranslation('pronos');
  const { orgId = '' } = useParams();
  const org = useOrg(orgId);
  const sections = useSections(orgId);
  const [params, setParams] = useSearchParams();
  const kind: Kind = params.get('type') === 'breves' ? 'briefs' : 'pronos';
  const filter = filterOf(params.get('filtre'));
  const role = org.data?.my_membership.role;
  const proposing = role === 'reader';
  const writer = Boolean(role) && !proposing;
  const briefTab: BriefTab =
    writer && params.get('filtre') === SCHEDULED_PARAM ? 'scheduled' : 'published';
  const chooseBriefs = (tab: BriefTab) =>
    setParams(
      { type: 'breves', ...(tab === 'scheduled' ? { filtre: SCHEDULED_PARAM } : {}) },
      { replace: true },
    );
  const choose = (next: { kind?: Kind; filter?: Filter }) => {
    const query: Record<string, string> = {};
    if ((next.kind ?? kind) === 'briefs') query.type = 'breves';
    const state = next.filter ?? filter;
    if (state !== 'open') query.filtre = PARAMS[state];
    setParams(query, { replace: true });
  };
  const onBriefs = kind === 'briefs';
  const [section, setSection] = useState('');
  const list = usePronoList(orgId, [...FILTERS[filter]], {
    section: section || undefined,
    enabled: !onBriefs,
    limit: PAGE_SIZE,
  });
  const briefList = useBriefList(orgId, {
    state: briefTab,
    // The tab of the address waits for the member's role.
    enabled: onBriefs && Boolean(role),
    limit: PAGE_SIZE,
  });
  const draftList = useBriefList(orgId, {
    state: 'draft',
    enabled: onBriefs && writer && briefTab === 'published',
    limit: DRAFTS_LIMIT,
  });
  const shown = onBriefs ? briefList : list;
  // The page shown: the first one again whenever what is listed changes.
  const listing = `${kind} ${filter} ${section} ${briefTab}`;
  const [paging, setPaging] = useState({ listing, page: 0 });
  if (paging.listing !== listing) setPaging({ listing, page: 0 });
  const loadedPages = shown.data?.pages.length ?? 0;
  const page = paging.listing === listing ? Math.min(paging.page, Math.max(loadedPages - 1, 0)) : 0;
  const items = list.data?.pages[page]?.items ?? [];
  const briefs = briefList.data?.pages[page]?.items ?? [];
  const drafts =
    briefTab === 'published' && page === 0 ? (draftList.data?.pages[0]?.items ?? []) : [];
  const hasNext = page + 1 < loadedPages || Boolean(shown.hasNextPage);
  const goTo = (next: number) => setPaging({ listing, page: next });
  const nextPage = () => {
    if (page + 1 < loadedPages) goTo(page + 1);
    else void shown.fetchNextPage().then(() => goTo(page + 1));
  };
  const waiting = useUnread(orgId).data?.pronos ?? [];
  const here = under(filter, waiting);
  const unreadBadge = (count: number) => ({
    count,
    label: t('common:tabs.unread', { count }),
  });
  // Those of the chosen filter and section that the pages up to this one do not reach.
  const loaded = new Set(
    (list.data?.pages.slice(0, page + 1) ?? []).flatMap((p) => p.items).map((prono) => prono.id),
  );
  const further = unreadBadge(
    total(
      here.filter(
        (prono) => (!section || prono.section_id === section) && !loaded.has(prono.prono_id),
      ),
    ),
  );

  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <h1 className={styles.question}>{t('list.title')}</h1>
        {org.data &&
          (!onBriefs ? (
            <ButtonLink to={`/o/${orgId}/pronos/nouveau`} variant="secondary">
              <Icon name="plus" size={12} /> {t(proposing ? 'list.propose' : 'list.new')}
            </ButtonLink>
          ) : (
            !proposing && (
              <ButtonLink to={`/o/${orgId}/breves/nouvelle`} variant="secondary">
                <Icon name="plus" size={12} /> {t('list.newBrief')}
              </ButtonLink>
            )
          ))}
      </div>
      <div className={styles.listColumns}>
        <div className={styles.listSide}>
          <div className={uiStyles.segmentedSwitch}>
            <Segmented
              stacked
              label={t('list.kinds')}
              value={kind}
              onChange={(value) => choose({ kind: value })}
              options={[
                {
                  value: 'pronos',
                  label: (
                    <>
                      {t('list.pronos')}
                      <CountBadge {...unreadBadge(total(waiting))} className={styles.kindBadge} />
                    </>
                  ),
                },
                { value: 'briefs', label: t('list.briefs') },
              ]}
            />
          </div>
        </div>
        <div className={styles.listMain}>
          <div className={styles.listBar}>
            {onBriefs && writer && (
              <div className={styles.filters} role="group" aria-label={t('list.briefFilters')}>
                {BRIEF_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={styles.filter}
                    aria-pressed={briefTab === tab}
                    onClick={() => chooseBriefs(tab)}
                  >
                    {t(`list.briefTab.${tab}`)}
                  </button>
                ))}
              </div>
            )}
            {!onBriefs && (
              <div className={styles.filters} role="group" aria-label={t('list.filters')}>
                {(Object.keys(FILTERS) as Filter[]).map((value) => {
                  const badge = unreadBadge(total(under(value, waiting)));
                  return (
                    <button
                      key={value}
                      type="button"
                      className={styles.filter}
                      aria-pressed={filter === value}
                      aria-label={countedName(t(`list.${value}`), badge)}
                      onClick={() => choose({ filter: value })}
                    >
                      {t(`list.${value}`)}
                      <CountBadge {...badge} className={styles.filterBadge} />
                    </button>
                  );
                })}
                {sections.data && sections.data.length > 1 && (
                  <select
                    className={styles.select}
                    aria-label={t('list.section')}
                    value={section}
                    onChange={(event) => setSection(event.target.value)}
                  >
                    <option value="">{t('list.allSections')}</option>
                    {sections.data.map((s) => {
                      const badge = unreadBadge(
                        total(here.filter((prono) => prono.section_id === s.id)),
                      );
                      return (
                        <option key={s.id} value={s.id} aria-label={countedName(s.name, badge)}>
                          {badge.count > 0
                            ? t('list.sectionCount', { name: s.name, count: badge.count })
                            : s.name}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}
            <Pager
              className={styles.pager}
              label={t('list.pages')}
              previousLabel={t('common:pager.previous')}
              nextLabel={t('common:pager.next')}
              hasPrevious={page > 0}
              hasNext={hasNext && !shown.isFetchingNextPage}
              onPrevious={() => goTo(page - 1)}
              onNext={nextPage}
              // The notifications wait on pronos, never on briefs.
              badge={onBriefs ? undefined : further}
            />
          </div>
          {shown.isPending ? (
            <p role="status">{t('common:shell.loading')}</p>
          ) : onBriefs ? (
            <div className={styles.days}>
              {drafts.length > 0 && <Drafts orgId={orgId} briefs={drafts} />}
              {briefs.length > 0 ? (
                <BriefDays orgId={orgId} briefs={briefs} />
              ) : (
                <p className={styles.empty}>
                  {t(briefTab === 'scheduled' ? 'list.emptyScheduled' : 'list.emptyBriefs')}
                </p>
              )}
            </div>
          ) : items.length === 0 ? (
            <p className={styles.empty}>{t('list.empty')}</p>
          ) : (
            <ul className={styles.list}>
              {items.map((prono) => (
                <PronoItem
                  key={prono.id}
                  orgId={orgId}
                  prono={prono}
                  unread={waiting.find((w) => w.prono_id === prono.id)?.unread ?? 0}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

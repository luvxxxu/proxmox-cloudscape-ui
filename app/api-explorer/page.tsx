"use client";

import { useEffect, useRef, useState } from 'react';
import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CollectionPreferences from '@cloudscape-design/components/collection-preferences';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FileUpload from '@cloudscape-design/components/file-upload';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import TextFilter from '@cloudscape-design/components/text-filter';
import { apiFetch } from '@/app/lib/api-client';
import { useTranslation } from '@/app/lib/use-translation';
import { useNotifications } from '@/app/components/notifications';
import { useSettings } from '@/app/components/settings-context';
import { InfoLink, usePageHelp } from '@/app/components/page-meta';
import { EmptyState, NoMatchState, formatMessage } from '@/app/components/collection-states';
import { buildApiRequest, isSecretParameter, isUploadOperation, isWebsocketOperation, redactApiData, effectiveParameter, operationParameters, responseFilename, type ApiCatalog, type ApiOperation, type ApiParameter } from '@/app/lib/proxmox-api-schema';

const PVE_API_URL = 'https://pve.proxmox.com/pve-docs/api-viewer/index.html';
const PAGE_SIZES = [10, 20, 50, 100];
const INVALID_CATALOG = 'invalid-catalog';

interface TablePreferences { pageSize?: number; wrapLines: boolean; stripedRows: boolean }

/** Keeps a short "{label}: value" hint as a sentence in constraint text. */
function sentences(parts: string[]) {
  return parts.filter(Boolean).map(part => /[.!?]$/.test(part) ? part : `${part}.`).join(' ');
}

export default function ApiExplorerPage() {
  usePageHelp('apiExplorer.overview');
  const { t } = useTranslation();
  const settings = useSettings();
  const [catalog, setCatalog] = useState<ApiCatalog | null>(null);
  const [error, setError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<ApiOperation | null>(null);
  const [lifecycle, setLifecycle] = useState({ dirty: false, pending: false });
  const [nextSelection, setNextSelection] = useState<{ operation: ApiOperation | null } | null>(null);
  const [selectionError, setSelectionError] = useState('');
  const [preferences, setPreferences] = useState<TablePreferences>({ wrapLines: true, stripedRows: false });
  const pageSize = preferences.pageSize ?? settings.pageSize;
  const requestSelection = (operation: ApiOperation | null) => {
    if (operation?.id === selected?.id) return;
    if (lifecycle.pending) { setSelectionError(t('apiExplorer.pendingSelection')); return; }
    setSelectionError('');
    if (lifecycle.dirty) { setNextSelection({ operation }); return; }
    setSelected(operation);
  };
  useEffect(() => {
    const controller = new AbortController();
    fetch('/proxmox-api-schema.json', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: ApiCatalog = await response.json();
      if (!Array.isArray(data.operations)) throw new Error(INVALID_CATALOG);
      if (controller.signal.aborted) return;
      setCatalog(data);
      setError('');
    }).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : String(error)); }).finally(() => { if (!controller.signal.aborted) setCatalogLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  const { items, collectionProps, filterProps, filteredItemsCount, paginationProps, actions } = useCollection(catalog?.operations ?? [], {
    filtering: {}, pagination: { pageSize }, sorting: {},
  });
  const total = catalog?.operations.length ?? 0;
  const retry = () => { setCatalogLoading(true); setError(''); setAttempt(value => value + 1); };
  const description = catalog
    ? `${t('apiExplorer.description')} ${formatMessage(t('apiExplorer.retrieved'), { date: new Date(catalog.retrievedAt).toISOString().slice(0, 10) })}`
    : t('apiExplorer.description');
  return <SpaceBetween size="l">
    {Boolean(error) && <Alert type="error" header={t('apiExplorer.loadError')} action={<Button onClick={retry}>{t('apiExplorer.retry')}</Button>}>{error === INVALID_CATALOG ? t('apiExplorer.invalidCatalog') : error}</Alert>}
    {Boolean(selectionError) && <Alert type="info" dismissible onDismiss={() => setSelectionError('')}>{selectionError}</Alert>}
    <Table {...collectionProps} items={items} trackBy="id" loading={catalogLoading} loadingText={t('apiExplorer.loading')}
      variant="full-page" stickyHeader resizableColumns wrapLines={preferences.wrapLines} stripedRows={preferences.stripedRows}
      empty={filterProps.filteringText
        ? <NoMatchState onClearFilter={() => actions.setFiltering('')} />
        : <EmptyState title={t('apiExplorer.empty')} description={t('apiExplorer.emptyDescription')} />}
      selectionType="single" selectedItems={selected ? [selected] : []} onSelectionChange={({ detail }) => requestSelection(detail.selectedItems[0] ?? null)}
      ariaLabels={{
        selectionGroupLabel: t('apiExplorer.selectionGroupLabel'),
        itemSelectionLabel: (_, item) => formatMessage(t('apiExplorer.selectOperation'), { name: item.id }),
        allItemsSelectionLabel: () => t('apiExplorer.selectionGroupLabel'),
        tableLabel: t('apiExplorer.title'),
      }}
      columnDefinitions={[
        { id: 'method', header: t('apiExplorer.methodColumn'), cell: item => item.method, sortingField: 'method', width: 110 },
        { id: 'path', header: t('apiExplorer.pathColumn'), cell: item => <Link onFollow={event => { event.preventDefault(); requestSelection(item); }} href="#operation">{item.path}</Link>, sortingField: 'path', isRowHeader: true, width: 420 },
        { id: 'description', header: t('apiExplorer.descriptionColumn'), cell: item => item.description, sortingField: 'description' },
      ]}
      header={
        <Header variant="awsui-h1-sticky" counter={catalog ? (selected ? `(1/${total})` : `(${total})`) : undefined} info={<InfoLink helpId="apiExplorer.overview" />} description={description}>
          {t('apiExplorer.title')}
        </Header>
      }
      filter={<TextFilter {...filterProps} filteringPlaceholder={t('apiExplorer.filterPlaceholder')} filteringAriaLabel={t('apiExplorer.filterAriaLabel')} countText={formatMessage(t('apiExplorer.matches'), { count: filteredItemsCount ?? 0 })} />}
      pagination={<Pagination {...paginationProps} ariaLabels={{ nextPageLabel: t('apiExplorer.nextPage'), previousPageLabel: t('apiExplorer.previousPage'), pageLabel: page => formatMessage(t('apiExplorer.pageLabel'), { page }) }} />}
      preferences={
        <CollectionPreferences
          title={t('apiExplorer.preferencesTitle')}
          confirmLabel={t('apiExplorer.preferencesConfirm')}
          cancelLabel={t('apiExplorer.preferencesCancel')}
          preferences={{ pageSize, wrapLines: preferences.wrapLines, stripedRows: preferences.stripedRows }}
          onConfirm={({ detail }) => setPreferences({ pageSize: detail.pageSize, wrapLines: !!detail.wrapLines, stripedRows: !!detail.stripedRows })}
          pageSizePreference={{ title: t('apiExplorer.pageSize'), options: PAGE_SIZES.map(size => ({ value: size, label: formatMessage(t('apiExplorer.operationsCount'), { count: size }) })) }}
          wrapLinesPreference={{ label: t('apiExplorer.wrapLines'), description: t('apiExplorer.wrapLinesDescription') }}
          stripedRowsPreference={{ label: t('apiExplorer.stripedRows'), description: t('apiExplorer.stripedRowsDescription') }}
        />
      }
    />
    {selected && <OperationForm key={selected.id} operation={selected} onClose={() => requestSelection(null)} onLifecycleChange={setLifecycle} />}
    {nextSelection && <Modal visible closeAriaLabel={t('apiExplorer.closeDialog')} onDismiss={() => setNextSelection(null)} header={t('apiExplorer.leaveOperationTitle')} footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs"><Button variant="link" onClick={() => setNextSelection(null)}>{t('apiExplorer.keepEditing')}</Button><Button variant="primary" onClick={() => { setSelected(nextSelection.operation); setNextSelection(null); setLifecycle({ dirty: false, pending: false }); }}>{t('apiExplorer.discardAndLeave')}</Button></SpaceBetween></Box>}>
      {t('apiExplorer.leaveOperationBody')}
    </Modal>}
  </SpaceBetween>;
}

function OperationForm({ operation, onClose, onLifecycleChange }: { operation: ApiOperation; onClose: () => void; onLifecycleChange: (state: { dirty: boolean; pending: boolean }) => void }) {
  const { t } = useTranslation();
  const { trackTask } = useNotifications();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState('{}');
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [result, setResult] = useState<{ data: unknown; task: boolean } | null>(null);
  const [download, setDownload] = useState<{ url: string; filename: string } | null>(null);
  const [extraOpen, setExtraOpen] = useState(false);
  const [leaveUrl, setLeaveUrl] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [optionalOpen, setOptionalOpen] = useState(false);
  const heading = useRef<HTMLDivElement>(null);
  const inputs = useRef<Record<string, { focus(): void } | null>>({});
  const busy = useRef(false);
  const mounted = useRef(true);
  const requestController = useRef<AbortController | null>(null);
  const approvedNavigation = useRef(false);
  const dirty = Object.values(fields).some(value => value !== '') || extra.trim() !== '{}' || files.length > 0 || result !== null || download !== null;
  const pendingMessage = t('apiExplorer.requestPendingStay');
  useEffect(() => { onLifecycleChange({ dirty, pending }); }, [dirty, pending, onLifecycleChange]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (operation.method === 'GET') requestController.current?.abort(); };
  }, [operation.method]);
  useEffect(() => {
    if (!dirty && !pending) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { if (!approvedNavigation.current) { event.preventDefault(); event.returnValue = ''; } };
    const beforeLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') as HTMLAnchorElement | null : null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault(); event.stopPropagation();
      if (busy.current) setError(pendingMessage);
      else setLeaveUrl(url.href);
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', beforeLink, true);
    return () => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('click', beforeLink, true); };
  }, [dirty, pending, pendingMessage]);
  useEffect(() => { heading.current?.scrollIntoView({ block: 'start' }); heading.current?.focus(); }, []);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download.url); }, [download]);
  const properties = Object.entries(operationParameters(operation));
  const upload = isUploadOperation(operation);
  const websocket = isWebsocketOperation(operation);
  const prepared = buildApiRequest(operation, fields, extra, files[0]);
  const visible = properties.filter(([name]) => !name.includes('[n]') && !(upload && ['filename', 'tmpfilename'].includes(name))).map(([name, definition]): [string, ApiParameter] => [name, effectiveParameter(definition, prepared.values)]);
  const required = visible.filter(([, definition]) => !definition.optional);
  const optional = visible.filter(([, definition]) => !!definition.optional);
  const inputErrors = Object.entries(errors).filter(([name]) => name !== '_confirm');
  const validateField = (name: string, value: string) => {
    const message = buildApiRequest(operation, { ...fields, [name]: value }, extra, files[0]).errors[name];
    setErrors(current => { const next = { ...current }; if (message) next[name] = message; else delete next[name]; return next; });
  };
  const update = (name: string, value: string) => {
    setFields(current => ({ ...current, [name]: value }));
    if (errors[name]) validateField(name, value);
  };
  const field = ([name, definition]: [string, ApiParameter]) => {
    const value = fields[name] ?? '';
    const options = definition.type === 'boolean'
      ? [{ label: t('apiExplorer.enabled'), value: '1' }, { label: t('apiExplorer.disabled'), value: '0' }]
      : definition.enum?.map(item => ({ label: String(item), value: String(item) }));
    const defaultHint = definition.default === undefined ? '' : formatMessage(t('apiExplorer.serverDefault'), { value: typeof definition.default === 'object' ? JSON.stringify(definition.default) : String(definition.default) });
    const constraint = sentences([
      defaultHint,
      definition.type === 'array' ? t('apiExplorer.enterJsonArray') : '',
      definition.minimum !== undefined ? formatMessage(t('apiExplorer.minimum'), { value: definition.minimum }) : '',
      definition.maximum !== undefined ? formatMessage(t('apiExplorer.maximum'), { value: definition.maximum }) : '',
    ]);
    const label = definition.optional ? <>{name} <i>- {t('apiExplorer.optional')}</i></> : name;
    return <FormField key={name} label={label} description={definition.description} errorText={errors[name]} constraintText={constraint || undefined}>
      {options ? <Select ref={instance => { inputs.current[name] = instance; }} onBlur={() => validateField(name, value)} selectedOption={options.find(option => option.value === value) ?? null} options={[...(definition.optional ? [{ label: t('apiExplorer.useServerDefault'), value: '' }] : []), ...options]} onChange={({ detail }) => update(name, detail.selectedOption.value ?? '')} disabled={pending} placeholder={t('apiExplorer.chooseOption')} />
        : !isSecretParameter(name) && (definition.type === 'array' || /cert|ssh|description|script|data|content/i.test(name))
          ? <Textarea ref={instance => { inputs.current[name] = instance; }} onBlur={() => validateField(name, value)} value={value} onChange={({ detail }) => update(name, detail.value)} disabled={pending} rows={3} />
          : <Input ref={instance => { inputs.current[name] = instance; }} onBlur={() => validateField(name, value)} value={value} onChange={({ detail }) => update(name, detail.value)} disabled={pending} type={isSecretParameter(name) ? 'password' : 'text'} autoComplete={false} />}
    </FormField>;
  };
  async function execute() {
    if (busy.current) return;
    busy.current = true;
    setPending(true); onLifecycleChange({ dirty: true, pending: true }); setConfirm(false); setError(''); setResult(null); setDownload(null); setReveal(false);
    requestController.current = new AbortController();
    try {
      const response = await apiFetch(prepared.url, { method: operation.method, body: prepared.body, maxRetries: 0, signal: requestController.current.signal });
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('json')) {
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
        const blob = await response.blob();
        if (mounted.current) {
          setDownload({ url: URL.createObjectURL(blob), filename: responseFilename(response.headers.get('content-disposition'), contentType) });
          setFields(current => Object.fromEntries(Object.entries(current).filter(([name]) => !isSecretParameter(name))));
          setExtra('{}'); setFiles([]);
        }
        return;
      }
      const json: unknown = await response.json();
      if (!json || typeof json !== 'object') throw new Error(t('apiExplorer.invalidEnvelope'));
      const envelope = json as Record<string, unknown>;
      if (!response.ok) {
        if (envelope.errors && typeof envelope.errors === 'object' && mounted.current) {
          setErrors(Object.fromEntries(Object.entries(envelope.errors).map(([key, value]) => [key, isSecretParameter(key) ? t('apiExplorer.sensitiveInvalid') : String(value)])));
          setOptionalOpen(true); setExtraOpen(true);
        }
        throw new Error(String(envelope.error || envelope.message || `HTTP ${response.status}`));
      }
      if (!Object.hasOwn(envelope, 'data')) throw new Error(t('apiExplorer.missingData'));
      const data = envelope.data;
      const task = typeof data === 'string' && data.startsWith('UPID:');
      if (task) trackTask(data, data.split(':')[1], `${operation.method} ${prepared.path}`);
      if (!mounted.current) return;
      setResult({ data: envelope, task });
      // Retain non-sensitive configuration so it can be corrected or reused.
      setFields(current => Object.fromEntries(Object.entries(current).filter(([name]) => !isSecretParameter(name))));
      setExtra('{}'); setFiles([]);
    } catch (error) {
      if (mounted.current) setError(error instanceof Error ? error.message : String(error));
    } finally { if (mounted.current) setPending(false); busy.current = false; }
  }
  function submit() {
    if (busy.current) return;
    setError('');
    setErrors(prepared.errors);
    const names = Object.keys(prepared.errors);
    if (names.length) {
      setOptionalOpen(true); setExtraOpen(true);
      setError(t('apiExplorer.correctFields'));
      const control = inputs.current[names[0]];
      if (control) control.focus();
      else { heading.current?.scrollIntoView({ block: 'start' }); heading.current?.focus(); }
      return;
    }
    if (operation.method === 'GET') void execute();
    else { setPhrase(''); setConfirm(true); }
  }
  const format = (data: unknown) => JSON.stringify(data, null, 2);
  return <div id="operation" ref={heading} tabIndex={-1}>
    <SpaceBetween size="l">
      <Container header={
        <Header variant="h2" description={operation.description}
          actions={<Button href={`${PVE_API_URL}#${operation.path}`} target="_blank" iconName="external" iconAlign="right" ariaLabel={`${t('apiExplorer.officialDocs')} (${operation.path})`}>{t('apiExplorer.officialDocs')}</Button>}>
          {operation.id}
        </Header>
      }>
        <form onSubmit={event => { event.preventDefault(); submit(); }}>
          <Form variant="embedded" errorText={error || undefined}
            actions={<SpaceBetween direction="horizontal" size="xs"><Button formAction="none" variant="link" onClick={onClose} disabled={pending}>{t('apiExplorer.close')}</Button><Button variant="primary" loading={pending} disabled={websocket}>{operation.method === 'GET' ? t('apiExplorer.read') : t('apiExplorer.reviewRequest')}</Button></SpaceBetween>}>
            <SpaceBetween size="l">
              {inputErrors.length > 0 && <Alert type="error" header={t('apiExplorer.inputErrors')}><ul>{inputErrors.map(([name, message]) => <li key={name}><b>{name === '_extra' ? t('apiExplorer.additionalParameters') : name}</b>: {message}</li>)}</ul></Alert>}
              {pending && <Alert type="info">{t('apiExplorer.processing')}</Alert>}
              {!!operation.deprecated && <Alert type="warning">{t('apiExplorer.deprecated')}</Alert>}
              {websocket ? <Alert type="info">{t('apiExplorer.websocketInfo')}</Alert> : <SpaceBetween size="l">
                <SpaceBetween size="m">
                  <Header variant="h3">{t('apiExplorer.requiredParameters')}</Header>
                  {required.length > 0 ? required.map(field) : <Box color="text-body-secondary">{t('apiExplorer.noRequiredParameters')}</Box>}
                </SpaceBetween>
                {upload && <FormField label={t('apiExplorer.uploadFile')} errorText={errors.filename}><FileUpload value={files} onChange={({ detail }) => { if (!pending) setFiles(detail.value); }} showFileSize showFileLastModified i18nStrings={{ uploadButtonText: () => t('apiExplorer.chooseFile'), dropzoneText: () => t('apiExplorer.dropFile'), removeFileAriaLabel: () => t('apiExplorer.removeFile'), limitShowFewer: t('apiExplorer.showFewerFiles'), limitShowMore: t('apiExplorer.showMoreFiles'), errorIconAriaLabel: t('apiExplorer.fileError') }} /></FormField>}
                {optional.length > 0 && <ExpandableSection headerText={formatMessage(t('apiExplorer.optionalParameters'), { count: optional.length })} expanded={optionalOpen} onChange={({ detail }) => setOptionalOpen(detail.expanded)}><SpaceBetween size="l">{optional.map(field)}</SpaceBetween></ExpandableSection>}
                <ExpandableSection expanded={extraOpen} onChange={({ detail }) => setExtraOpen(detail.expanded)} headerText={t('apiExplorer.indexedParameters')}>
                  <SpaceBetween size="s">
                    <FormField label={t('apiExplorer.parameters')} description={t('apiExplorer.parametersDescription')} errorText={errors._extra}>
                      <Textarea ref={instance => { inputs.current._extra = instance; }} value={extra} onChange={({ detail }) => { setExtra(detail.value); setErrors(current => { const next = { ...current }; delete next._extra; return next; }); }} rows={5} disabled={pending} />
                    </FormField>
                    {properties.filter(([name]) => name.includes('[n]')).map(([name, definition]) => <Box key={name}><Box variant="code">{name}</Box>: {definition.description}</Box>)}
                  </SpaceBetween>
                </ExpandableSection>
              </SpaceBetween>}
              <ExpandableSection headerText={t('apiExplorer.permissionsAndResponse')}><Textarea readOnly value={format({ permissions: operation.permissions, returns: operation.returns })} rows={8} ariaLabel={t('apiExplorer.permissionsAriaLabel')} /></ExpandableSection>
            </SpaceBetween>
          </Form>
        </form>
      </Container>
      {result && <Container header={<Header variant="h2" actions={<SpaceBetween size="xs" direction="horizontal"><Button onClick={() => { setResult(null); setReveal(false); }}>{t('apiExplorer.clearResponse')}</Button><Button onClick={() => setReveal(value => !value)}>{reveal ? t('apiExplorer.hideSensitive') : t('apiExplorer.revealSensitive')}</Button></SpaceBetween>}>{t('apiExplorer.response')}</Header>}>
        <SpaceBetween size="m"><Alert type={result.task ? 'info' : 'success'}>{result.task ? t('apiExplorer.taskAccepted') : t('apiExplorer.requestCompleted')}</Alert><Textarea readOnly value={format(reveal ? result.data : redactApiData(result.data, true))} rows={14} ariaLabel={t('apiExplorer.responseAriaLabel')} /></SpaceBetween>
      </Container>}
      {download && <Alert type="success" action={<Button href={download.url} download={download.filename}>{t('apiExplorer.saveFile')}</Button>}>{t('apiExplorer.fileReady')}</Alert>}
      {confirm && <Modal visible closeAriaLabel={t('apiExplorer.closeDialog')} onDismiss={() => setConfirm(false)} header={t('apiExplorer.reviewChange')} size="large" footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs"><Button variant="link" onClick={() => setConfirm(false)}>{t('apiExplorer.cancel')}</Button><Button variant="primary" onClick={() => { if (operation.method === 'DELETE' && phrase !== prepared.path) { setErrors(current => ({ ...current, _confirm: t('apiExplorer.pathMismatch') })); return; } void execute(); }}>{operation.method === 'DELETE' ? t('apiExplorer.delete') : t('apiExplorer.execute')}</Button></SpaceBetween></Box>}>
        <SpaceBetween size="m"><Alert type="warning">{t('apiExplorer.changeWarning')}</Alert><Box variant="code">{operation.method} {prepared.path}</Box><Textarea readOnly value={format(redactApiData(prepared.values))} rows={8} ariaLabel={t('apiExplorer.requestedValues')} />{upload && <Box>{formatMessage(t('apiExplorer.fileSize'), { name: files[0]?.name ?? '', size: files[0]?.size ?? 0 })}</Box>}{operation.method === 'DELETE' && <FormField label={t('apiExplorer.confirmPath')} description={prepared.path} errorText={errors._confirm}><Input value={phrase} onChange={({ detail }) => setPhrase(detail.value)} autoFocus /></FormField>}</SpaceBetween>
      </Modal>}
      {leaveUrl && <Modal visible closeAriaLabel={t('apiExplorer.closeDialog')} onDismiss={() => setLeaveUrl(null)} header={t('apiExplorer.leavePageTitle')} footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs"><Button variant="link" onClick={() => setLeaveUrl(null)}>{t('apiExplorer.keepEditing')}</Button><Button variant="primary" onClick={() => { approvedNavigation.current = true; window.location.assign(leaveUrl); }}>{t('apiExplorer.discardAndLeave')}</Button></SpaceBetween></Box>}>
        {t('apiExplorer.leavePageBody')}
      </Modal>}
    </SpaceBetween>
  </div>;
}


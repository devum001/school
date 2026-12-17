import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useSchool } from '../../app/useSchool';
import { documentWithBranding } from '../../lib/documentData';
import { repository } from '../../lib/repository';
import type { GeneratedDocument } from '../../types/ledger';
import { AppIcon, Button } from '../ui/Primitives';
import {
  documentPng,
  downloadDocumentPdf,
  printGeneratedDocument,
  resolveDocumentAssetUrl,
} from '../../lib/documentRendering';
import { communicationError } from '../../lib/communication';
import { money } from '../../lib/config';
export default function GeneratedDocumentPreview({
  data,
  compact = false,
  actions = true,
  brandingMode = 'school',
}: {
  data: GeneratedDocument;
  compact?: boolean;
  actions?: boolean;
  brandingMode?: 'school' | 'draft';
}) {
  const state = useSchool();
  const renderedData = useMemo(() => {
    if (brandingMode === 'draft') return data;
    const effectiveState = state.documentTemplates
      ? state
      : { ...state, documentTemplates: repository.getSnapshot().documentTemplates };
    return documentWithBranding(effectiveState, data);
  }, [state, data, brandingMode]);
  return <DocumentPreview data={renderedData} compact={compact} actions={actions} />;
}

function DocumentSheet({ data }: { data: GeneratedDocument }) {
  const id = data.template.templateId;
  const hex = data.template.accent;
  const light =
    parseInt(hex.slice(1, 3), 16) * 0.299 +
      parseInt(hex.slice(3, 5), 16) * 0.587 +
      parseInt(hex.slice(5, 7), 16) * 0.114 >
    160;
  const ink = light ? '#173b42' : hex;
  const contrast = light ? '#173b42' : '#ffffff';
  const centered = id === 'classic' || id === 'frame';
  const mode =
    id === 'minimal' || (id === 'ribbon' && data.kind === 'Fee Receipt')
      ? 'cards'
      : id === 'ledger' || id === 'frame'
        ? 'table'
        : 'rows';
  const headerSrc = data.branding?.header ? resolveDocumentAssetUrl(data.branding.header) : '';
  const logoSrc = data.branding?.logo ?? data.schoolLogo;
  const resolvedLogo = logoSrc ? resolveDocumentAssetUrl(logoSrc) : '';
  const watermarkRaw = data.template.watermark
    ? data.branding?.watermark || data.branding?.logo || data.schoolLogo
    : undefined;
  const watermarkSrc = watermarkRaw ? resolveDocumentAssetUrl(watermarkRaw) : '';
  const signatureSrc = data.branding?.signature
    ? resolveDocumentAssetUrl(data.branding.signature)
    : '';
  const stampSrc = data.branding?.stamp ? resolveDocumentAssetUrl(data.branding.stamp) : '';
  const footerSrc = data.branding?.footer ? resolveDocumentAssetUrl(data.branding.footer) : '';
  const darkAmount = id === 'ledger' || id === 'sidebar';
  const docTitle = data.title || data.kind;

  return (
    <article
      className={`doc-sheet doc-tpl-${id}`}
      aria-label={`${docTitle} preview — ${data.recipientName} — ${money(data.amount)}`}
      style={
        {
          '--doc-accent': hex,
          '--doc-ink': ink,
          '--doc-contrast': contrast,
        } as CSSProperties
      }
    >
      {watermarkSrc && (
        <img className="doc-sheet-watermark" src={watermarkSrc} alt="" aria-hidden="true" />
      )}
      <div className="doc-sheet-content">
        {headerSrc && <img className="doc-sheet-header" src={headerSrc} alt="School letterhead" />}

        <div className={`doc-sheet-identity ${centered ? 'is-centered' : ''}`}>
          {resolvedLogo && <img className="doc-sheet-logo" src={resolvedLogo} alt="School logo" />}
          <div className="doc-sheet-school">{data.schoolName}</div>
        </div>

        <div className={`doc-sheet-title ${centered ? 'is-centered' : ''}`}>
          <div className="doc-sheet-kind">{docTitle.toUpperCase()}</div>
          <div className="doc-sheet-number">No. {data.number}</div>
        </div>

        <div className={`doc-sheet-fields doc-mode-${mode}`}>
          {data.fields.map((field) => (
            <div key={field.label} className="doc-sheet-field">
              <div className="doc-sheet-label">{field.label}</div>
              <div className="doc-sheet-value">{field.value}</div>
            </div>
          ))}
        </div>

        <div className={`doc-sheet-amount ${darkAmount ? 'is-dark' : ''}`}>
          <span className="doc-sheet-amount-label">{data.amountLabel}</span>
          <strong className="doc-sheet-amount-value">{money(data.amount)}</strong>
        </div>

        <div className="doc-sheet-signs">
          <div className="doc-sheet-stamp-box">
            {stampSrc && (
              <>
                <img src={stampSrc} alt="School Stamp" />
                <span>School Stamp</span>
              </>
            )}
          </div>
          <div className="doc-sheet-sig-box">
            <div className="doc-sheet-sig-img">
              {signatureSrc && <img src={signatureSrc} alt="Authorized Signatory" />}
            </div>
            <div className="doc-sheet-sig-line" />
            <span>Authorized Signatory</span>
          </div>
        </div>

        {footerSrc ? (
          <img className="doc-sheet-footer-img" src={footerSrc} alt="Document footer" />
        ) : (
          <div className="doc-sheet-footer-text">
            {data.title === 'Fee Due Slip'
              ? 'Generated from the student fee account. Please retain for your records.'
              : 'Generated from the recorded payment. Please retain for your records.'}
          </div>
        )}
      </div>
    </article>
  );
}

// Receives verified document data directly, without subscribing to demo persistence.
export function DocumentPreview({
  data: renderedData,
  compact = false,
  actions = true,
}: {
  data: GeneratedDocument;
  compact?: boolean;
  actions?: boolean;
}) {
  const data = renderedData;
  const docTitle = data.title || data.kind;
  const [image, setImage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!compact) return;
    let current = true;
    documentPng(renderedData, 600)
      .then((value) => {
        if (current) {
          setImage(value);
          setError('');
        }
      })
      .catch((cause) => {
        if (current) setError(communicationError(cause));
      });
    return () => {
      current = false;
    };
  }, [renderedData, compact]);
  const act = async (print: boolean) => {
    setBusy(true);
    try {
      if (print) await printGeneratedDocument(renderedData);
      else await downloadDocumentPdf(renderedData);
      setError('');
    } catch (cause) {
      setError(communicationError(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`generated-document ${compact ? 'compact' : ''}`}>
      {compact ? (
        image ? (
          <img
            src={image}
            alt={`${docTitle} preview — ${data.recipientName} — ${money(data.amount)}`}
          />
        ) : (
          <p role="status">Preparing {docTitle.toLowerCase()}…</p>
        )
      ) : (
        <DocumentSheet data={renderedData} />
      )}
      {actions && (
        <div className="modal-actions">
          <Button
            variant="secondary"
            disabled={busy || (compact && !image)}
            onClick={() => void act(true)}
          >
            <AppIcon name="document" size={16} />
            Print {docTitle}
          </Button>
          <Button
            disabled={busy || (compact && !image)}
            onClick={() => void act(false)}
          >
            <AppIcon name="download" size={16} />
            Download {docTitle}
          </Button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

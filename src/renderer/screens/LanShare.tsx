import { useEffect, useState } from "react";
import type { LanInfo } from "../../../electron/api-types";

// Desktop-only dialog: shows where a phone/other PC connects (LAN URL + access
// code) to view the currently-open save. Read-only, same-Wi-Fi, code-gated.
export function LanShare({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [info, setInfo] = useState<LanInfo | null>(null);

  useEffect(() => {
    void window.api
      .getLanInfo()
      .then(setInfo)
      .catch(() => setInfo({ running: false, code: "", ip: "", apiPort: 0, uiPort: 0, url: "", qr: "" }));
  }, []);

  return (
    <div className="hub-modal" onClick={onClose} role="presentation">
      <div className="hub-modal-card lan-share" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Phone access">
        <div className="hub-modal-h">
          <span>View on your phone</span>
          <button type="button" className="hub-modal-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="lan-share-body">
          {!info ? (
            <p className="ov-empty">Starting the phone server…</p>
          ) : !info.running ? (
            <p className="ov-empty">The phone server didn't start (port {info.apiPort} may be in use).</p>
          ) : (
            <>
              {info.qr ? (
                <div className="lan-share-qr">
                  <img src={info.qr} alt={`QR code to open ${info.url}`} width={200} height={200} />
                  <span className="lan-share-qr-cap">Scan with your phone camera — the code's baked in.</span>
                </div>
              ) : null}
              <p className="lan-share-lead">
                Or, on a phone/other computer <strong>on the same Wi-Fi</strong>, open this in any browser:
              </p>
              <div className="lan-share-url">
                http://{info.ip}:{info.uiPort}
              </div>
              <p className="lan-share-lead">…then enter the access code:</p>
              <div className="lan-share-code">{info.code}</div>
              <p className="lan-share-hint">
                Read-only — the phone views whatever save this PC has open, and refreshes on demand. Only devices on your network can reach it, and only with the code.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

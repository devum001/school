import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { usePwaInstall } from '../../src/app/usePwaInstall';
import PwaInstallModal from '../../src/components/layout/PwaInstallModal';
import '../../src/styles/global.css';

function Fixture() {
  const install = usePwaInstall();
  const [open, setOpen] = useState(false);
  return (
    <>
      <output data-testid="prompt">{String(install.hasNativePrompt)}</output>
      <output data-testid="installed">{String(install.isInstalled)}</output>
      <button onClick={() => void install.promptInstall()}>Native install</button>
      <button onClick={() => setOpen(true)}>Instructions</button>
      <PwaInstallModal open={open} onClose={() => setOpen(false)} isIos isIosSafari />
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);

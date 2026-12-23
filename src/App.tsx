import { useEffect, useRef, useState } from 'react';
import type { AppTab } from './types';
import { parseInitialRoomParams } from './utils/room';
import { useMirrorSession } from './hooks/useMirrorSession';
import { Header } from './components/Header';
import { LandingStudio } from './components/LandingStudio';
import { HostStudio } from './components/HostStudio';
import { ViewerStage } from './components/ViewerStage';
import { NetworkDiagnostics } from './components/NetworkDiagnostics';
import { FreeServerGuide } from './components/FreeServerGuide';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [initialJoinCode, setInitialJoinCode] = useState('');
  const autoJoinedRef = useRef(false);

  const session = useMirrorSession();

  useEffect(() => {
    const parsed = parseInitialRoomParams(window.location.search);
    if (parsed.roomCode) {
      setInitialJoinCode(parsed.roomCode);
      if (!autoJoinedRef.current && parsed.role === 'viewer') {
        autoJoinedRef.current = true;
        void session.joinRoom(parsed.roomCode);
      }
    }
  }, [session.joinRoom]);

  function handleCreateNewRoom() {
    setActiveTab('studio');
    void session.createRoom();
  }

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F1F5F9] flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onCreateNewRoom={handleCreateNewRoom}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {activeTab === 'studio' && (
          <>
            {session.role === 'idle' && (
              <LandingStudio
                iceConfig={session.iceConfig}
                initialJoinCode={initialJoinCode}
                errorMessage={session.errorMessage}
                isBusy={session.signalingStatus === 'connecting'}
                onCreateRoom={handleCreateNewRoom}
                onJoinRoom={(code) => void session.joinRoom(code)}
                onOpenGuide={() => setActiveTab('guide')}
                onOpenNetworkTest={() => setActiveTab('network')}
                onClearError={() => session.setErrorMessage(null)}
              />
            )}

            {session.role === 'host' && (
              <HostStudio
                roomCode={session.roomCode}
                signalingStatus={session.signalingStatus}
                iceConfig={session.iceConfig}
                localStream={session.localStream}
                isSharing={session.isSharing}
                includeAudio={session.includeAudio}
                qualityPreset={session.qualityPreset}
                viewers={session.viewers}
                stats={session.stats}
                errorMessage={session.errorMessage}
                onToggleAudio={() => session.setIncludeAudio((prev) => !prev)}
                onChangeQuality={session.setQualityPreset}
                onStartSharing={() => void session.startSharing()}
                onStopSharing={session.stopSharing}
                onCloseRoom={session.leaveOrCloseRoom}
                onDismissError={() => session.setErrorMessage(null)}
              />
            )}

            {session.role === 'viewer' && (
              <ViewerStage
                roomCode={session.roomCode}
                hostName={session.hostName}
                hostSharing={session.hostSharing}
                signalingStatus={session.signalingStatus}
                peerState={session.peerState}
                iceConfig={session.iceConfig}
                remoteStream={session.remoteStream}
                stats={session.stats}
                errorMessage={session.errorMessage}
                onLeaveRoom={session.leaveOrCloseRoom}
                onDismissError={() => session.setErrorMessage(null)}
              />
            )}
          </>
        )}

        {activeTab === 'network' && (
          <NetworkDiagnostics
            iceConfig={session.iceConfig}
            isLoadingConfig={session.isLoadingIceConfig}
            onRefreshConfig={session.refreshIceConfig}
          />
        )}

        {activeTab === 'guide' && <FreeServerGuide iceConfig={session.iceConfig} />}
      </main>

      <footer className="border-t border-[#1A202C] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#64748B] sm:px-6 lg:px-8">
          <span>مرآة — مشاركة وعكس الشاشة مباشرة عبر WebRTC</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('network')}
              className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
            >
              اختبار الاتصال
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
            >
              إعداد Metered Open Relay
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

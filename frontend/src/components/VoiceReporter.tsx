import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2 } from 'lucide-react';
import { useI18n } from '../i18n';

interface VoiceReporterProps {
  language: 'en' | 'ta';
  onTranscript: (text: string, voiceLang: string) => void;
  instructionsText?: string;
}

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

export const VoiceReporter: React.FC<VoiceReporterProps> = ({ language, onTranscript, instructionsText }) => {
  const { t } = useI18n();
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const recRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) setSupported(false);
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const startListening = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSupported(false);
      setStatusMsg(t.report.voiceUnsupported);
      return;
    }
    const langCode = language === 'ta' ? 'ta-IN' : 'en-IN';
    try {
      const rec = new SpeechRec();
      rec.lang = langCode;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        setListening(true);
        setStatusMsg(t.report.voiceListening);
      };
      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          onTranscript(transcript.trim(), langCode);
        }
      };
      rec.onerror = (event: any) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setStatusMsg(t.report.voiceDenied);
        } else {
          setStatusMsg(t.report.voiceError);
        }
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setStatusMsg(t.report.voiceError);
    }
  };

  const stopListening = () => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  };

  const readAloud = () => {
    if (!('speechSynthesis' in window)) {
      setStatusMsg(t.report.voiceTtsUnsupported);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(instructionsText || t.report.subtitle);
      utter.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
      window.speechSynthesis.speak(utter);
    } catch {
      setStatusMsg(t.report.voiceTtsUnsupported);
    }
  };

  return (
    <div className="rounded-md border border-jal-border bg-jal-ice/80 p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-jal-deep">{t.report.voiceTitle}</div>
        <div className="flex flex-wrap items-center gap-2">
          {supported ? (
            <button
              type="button"
              onClick={listening ? stopListening : startListening}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                listening
                  ? 'bg-red-700 text-white hover:bg-red-800'
                  : 'bg-jal-ocean text-white hover:bg-jal-deep'
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Mic className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{listening ? t.report.voiceStop : t.report.voiceStart}</span>
            </button>
          ) : (
            <span className="text-[11px] font-medium text-amber-800">{t.report.voiceUnsupported}</span>
          )}
          <button
            type="button"
            onClick={readAloud}
            className="inline-flex items-center gap-1 rounded-md border border-jal-border bg-jal-card px-2.5 py-1.5 text-xs font-medium text-jal-navy hover:bg-jal-secondary"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.report.voiceReadAloud}</span>
          </button>
        </div>
      </div>
      <p className="text-[11px] text-jal-slate">{t.report.voiceHint}</p>
      {statusMsg && (
        <p role="status" aria-live="polite" className="text-xs font-medium text-jal-deep">
          {statusMsg}
        </p>
      )}
    </div>
  );
};

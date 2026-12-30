package app.panel.show;

import android.content.Intent;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Locale;

/** Speech in and out, using the services already installed on the tablet. Call listen/stop on the main thread. */
final class Voice implements RecognitionListener {
    private final MainActivity a;
    private SpeechRecognizer rec;
    private TextToSpeech tts;
    private boolean ttsReady;
    private String pending;

    Voice(MainActivity a) {
        this.a = a;
        tts = new TextToSpeech(a, st -> {
            if (st != TextToSpeech.SUCCESS || tts == null) return;
            Locale l = lang();
            if (tts.isLanguageAvailable(l) < TextToSpeech.LANG_AVAILABLE) l = new Locale("es");
            tts.setLanguage(l);
            tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { say("speaking", ""); }
                @Override public void onDone(String id) { say("spoken", ""); }
                @Override public void onError(String id) { say("spoken", ""); }
                @Override public void onStop(String id, boolean i) { say("spoken", ""); }
            });
            ttsReady = true;
            if (pending != null) { speak(pending); pending = null; }
        });
    }

    private static Locale lang() {
        Locale d = Locale.getDefault();
        return "es".equals(d.getLanguage()) ? d : new Locale("es", "US");
    }

    private static void say(String state, String text) {
        try { MainActivity.emit("voice", new JSONObject().put("state", state).put("text", text)); } catch (JSONException ignored) { }
    }

    void speak(String text) {
        if (!ttsReady) { pending = text; return; }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "p");
    }

    void hush() { pending = null; if (ttsReady) tts.stop(); }

    void listen() {
        hush();
        if (!SpeechRecognizer.isRecognitionAvailable(a)) { say("error", "La tablet no tiene reconocimiento de voz. Instala o activa la app de Google."); return; }
        if (rec != null) rec.destroy();
        rec = SpeechRecognizer.createSpeechRecognizer(a);
        rec.setRecognitionListener(this);
        rec.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang().toLanguageTag())
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true));
    }

    void stopListening() { if (rec != null) { rec.destroy(); rec = null; } }

    void destroy() { stopListening(); if (tts != null) { tts.shutdown(); tts = null; ttsReady = false; } }

    private static String best(Bundle b) {
        ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null || l.isEmpty() ? "" : l.get(0);
    }

    @Override public void onReadyForSpeech(Bundle b) { say("ready", ""); }
    @Override public void onPartialResults(Bundle b) { String t = best(b); if (!t.isEmpty()) say("partial", t); }
    @Override public void onResults(Bundle b) { say("final", best(b)); }
    @Override public void onError(int e) {
        String m;
        switch (e) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: m = "No te he oído. Toca el micrófono y prueba otra vez."; break;
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER: m = "No hay conexión para reconocer la voz."; break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: m = "Falta el permiso del micrófono, para Panel o para la app de Google."; break;
            default: m = "El reconocimiento de voz ha fallado (error " + e + "). Prueba otra vez.";
        }
        say("error", m);
    }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float v) { }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onEvent(int t, Bundle b) { }
}

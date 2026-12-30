package app.panel.show;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import org.json.JSONObject;

public class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (i.getData() == null) return;
        try {
            JSONObject o = Alarms.fired(c, i.getData().getSchemeSpecificPart());
            if (o != null) c.startForegroundService(new Intent(c, RingService.class).putExtra("item", o.toString()));
        } catch (Exception e) { Log.e("Panel", "alarm", e); }
    }
}

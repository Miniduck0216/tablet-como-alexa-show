package app.panel.show;
import org.json.JSONArray;
import java.util.*;
public class NextAt {
  static void eq(long got, int d, int h, int m) { Calendar c = new GregorianCalendar(2026, 11, d, h, m, 0); if (got != c.getTimeInMillis()) throw new AssertionError(new Date(got) + " != " + c.getTime()); }
  public static void main(String[] a) throws Exception {
    long wed3pm = new GregorianCalendar(2026, 11, 23, 15, 0, 0).getTimeInMillis();
    eq(Alarms.nextAt(17, 0, null, wed3pm), 23, 17, 0);
    eq(Alarms.nextAt(7, 30, new JSONArray(), wed3pm), 24, 7, 30);
    eq(Alarms.nextAt(15, 0, null, wed3pm), 24, 15, 0);
    eq(Alarms.nextAt(7, 0, new JSONArray("[1,2,3,4,5]"), wed3pm + 2 * 86400000L), 28, 7, 0);
    eq(Alarms.nextAt(14, 0, new JSONArray("[3]"), wed3pm), 30, 14, 0);
    System.out.println("nextAt ok");
  }
}

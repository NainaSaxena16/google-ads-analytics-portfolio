# Small wrapper around winsqlite3.dll, the SQLite engine that ships with Windows.
if (-not ('MiniSqlite' -as [type])) {
  Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public class MiniSqlite {
  const string L = "winsqlite3.dll"; const CallingConvention S = CallingConvention.StdCall;
  [DllImport(L, CallingConvention=S)] static extern int sqlite3_open(byte[] f, out IntPtr db);
  [DllImport(L, CallingConvention=S)] static extern int sqlite3_prepare_v2(IntPtr db, IntPtr sql, int n, out IntPtr st, out IntPtr tail);
  [DllImport(L, CallingConvention=S)] static extern int sqlite3_step(IntPtr st);
  [DllImport(L, CallingConvention=S)] static extern int sqlite3_finalize(IntPtr st);
  [DllImport(L, CallingConvention=S)] static extern int sqlite3_column_count(IntPtr st);
  [DllImport(L, CallingConvention=S)] static extern IntPtr sqlite3_column_name(IntPtr st, int i);
  [DllImport(L, CallingConvention=S)] static extern IntPtr sqlite3_column_text(IntPtr st, int i);
  [DllImport(L, CallingConvention=S)] static extern IntPtr sqlite3_errmsg(IntPtr db);
  IntPtr db;
  [DllImport(L, CallingConvention=S)] static extern int sqlite3_close(IntPtr db);
  public MiniSqlite(string path) { if (sqlite3_open(Encoding.UTF8.GetBytes(path + "\0"), out db) != 0) throw new Exception("cannot open database"); }
  public void Close() { if (db != IntPtr.Zero) { sqlite3_close(db); db = IntPtr.Zero; } }
  static string Str(IntPtr p) {
    if (p == IntPtr.Zero) return ""; int n = 0; while (Marshal.ReadByte(p, n) != 0) n++;
    byte[] b = new byte[n]; Marshal.Copy(p, b, 0, n); return Encoding.UTF8.GetString(b);
  }
  static string Csv(string s) { return s.IndexOfAny(new char[]{',','"','\n'}) >= 0 ? "\"" + s.Replace("\"", "\"\"") + "\"" : s; }
  // Runs every statement in the text. Returns one CSV text per SELECT.
  public List<string> Run(string sql) {
    List<string> res = new List<string>(); byte[] b = Encoding.UTF8.GetBytes(sql + "\0");
    GCHandle h = GCHandle.Alloc(b, GCHandleType.Pinned);
    try {
      IntPtr p = h.AddrOfPinnedObject();
      while (Marshal.ReadByte(p) != 0) {
        IntPtr st, tail;
        if (sqlite3_prepare_v2(db, p, -1, out st, out tail) != 0) throw new Exception(Str(sqlite3_errmsg(db)));
        p = tail; if (st == IntPtr.Zero) continue;
        int cols = sqlite3_column_count(st); StringBuilder o = new StringBuilder();
        for (int i = 0; i < cols; i++) o.Append(i > 0 ? "," : "").Append(Csv(Str(sqlite3_column_name(st, i))));
        int rc;
        while ((rc = sqlite3_step(st)) == 100) {
          o.Append("\n"); for (int i = 0; i < cols; i++) o.Append(i > 0 ? "," : "").Append(Csv(Str(sqlite3_column_text(st, i))));
        }
        string err = rc == 101 ? null : Str(sqlite3_errmsg(db)); sqlite3_finalize(st);
        if (err != null) throw new Exception(err);
        if (cols > 0) res.Add(o.ToString());
      }
    } finally { h.Free(); }
    return res;
  }
}
'@
}

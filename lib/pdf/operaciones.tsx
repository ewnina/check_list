import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { moneda } from "@/lib/fumi";
import { SECCIONES_OP, type DatosOp, type FilaOp } from "@/lib/operaciones";
import { EMPRESA } from "./empresa";

const GRIS = "#6c757d";
const BORDE = "#b8bec4";

const e = StyleSheet.create({
  pagina: { padding: 28, paddingBottom: 38, fontSize: 8.5, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", alignItems: "center", marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: BORDE },
  logo: { width: 48, marginRight: 10 },
  titulo: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  muted: { color: GRIS },
  resumen: { flexDirection: "row", gap: 8, marginBottom: 6 },
  caja: { flex: 1, padding: 7, borderWidth: 1, borderColor: BORDE, borderRadius: 3 },
  cajaNumero: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  seccion: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 4 },
  fila: { flexDirection: "row", borderLeftWidth: 1, borderBottomWidth: 1, borderColor: BORDE },
  cab: { backgroundColor: "#60B0E0", color: "#203870", fontFamily: "Helvetica-Bold" },
  celda: { padding: 3, borderRightWidth: 1, borderColor: BORDE },
  derecha: { textAlign: "right" },
  pie: { position: "absolute", bottom: 14, left: 28, right: 28, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: GRIS },
});

function Tabla({ filas, conMonto, conCobro }: { filas: FilaOp[]; conMonto: boolean; conCobro: boolean }) {
  const cols = conCobro
    ? [
        { t: "Fecha", w: "8%" },
        { t: "Referencia", w: "10%" },
        { t: "Cliente", w: "17%" },
        { t: "Sede", w: "13%" },
        { t: "Detalle", w: "22%" },
        { t: "Condición", w: "11%" },
        { t: "Cobro", w: "10%" },
        { t: "Estado", w: "9%" },
      ]
    : conMonto
    ? [
        { t: "Fecha", w: "9%" },
        { t: "Referencia", w: "11%" },
        { t: "Cliente", w: "19%" },
        { t: "Sede", w: "15%" },
        { t: "Detalle", w: "21%" },
        { t: "Estado", w: "10%" },
        { t: "Monto", w: "15%" },
      ]
    : [
        { t: "Fecha", w: "10%" },
        { t: "Referencia", w: "12%" },
        { t: "Cliente", w: "21%" },
        { t: "Sede", w: "17%" },
        { t: "Detalle", w: "28%" },
        { t: "Estado", w: "12%" },
      ];

  return (
    <View>
      <View style={[e.fila, e.cab, { borderTopWidth: 1 }]} wrap={false}>
        {cols.map((c) => (
          <Text key={c.t} style={[e.celda, { width: c.w }, c.t === "Monto" ? e.derecha : {}]}>{c.t}</Text>
        ))}
      </View>
      {filas.map((x, i) => {
        const valores = conCobro
          ? [x.fecha, x.referencia, x.cliente, x.sede, x.detalle, x.condicion, x.cobro, x.estado]
          : [x.fecha, x.referencia, x.cliente, x.sede, x.detalle, x.estado, ...(conMonto ? [moneda(x.monto)] : [])];
        return (
          <View key={i} style={[e.fila, i % 2 === 1 ? { backgroundColor: "#f4f6f9" } : {}]} wrap={false}>
            {valores.map((v, j) => (
              <Text key={j} style={[e.celda, { width: cols[j].w }, conMonto && j === 6 ? e.derecha : {}]}>{v}</Text>
            ))}
          </View>
        );
      })}
    </View>
  );
}

export type EncabezadoOp = { desde: string; hasta: string; cliente: string | null; tipo: string; contrato: string | null; generado: string };

export function OperacionesPDF({
  datos,
  encabezado,
  logo,
  esAdmin,
  maximo,
}: {
  datos: DatosOp;
  encabezado: EncabezadoOp;
  logo: Buffer | null;
  esAdmin: boolean;
  maximo: number;
}) {
  const secciones = SECCIONES_OP.filter((s) => s.id !== "facturacion" || esAdmin);
  const periodo = `${encabezado.desde || "inicio"} al ${encabezado.hasta || "hoy"}`;

  return (
    <Document title="Reporte de operaciones realizadas" author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={e.pagina}>
        <View style={e.encabezado}>
          {logo && <Image src={logo} style={e.logo} />}
          <View>
            <Text style={e.titulo}>Reporte de operaciones realizadas</Text>
            <Text style={e.muted}>
              Período: {periodo} · Cliente: {encabezado.cliente ?? "Todos"} · Tipo de cliente: {encabezado.tipo}
              {encabezado.contrato ? ` · Contrato: ${encabezado.contrato}` : ""} · Generado: {encabezado.generado}
            </Text>
          </View>
        </View>

        <View style={e.resumen}>
          {secciones.map((s) => (
            <View key={s.id} style={e.caja}>
              <Text style={e.cajaNumero}>{datos[s.id].total}</Text>
              <Text>{s.titulo}</Text>
              {s.id === "facturacion" && <Text style={e.muted}>Facturado: {moneda(datos.facturado)}</Text>}
            </View>
          ))}
        </View>

        {secciones.map((s) => {
          const { filas, total } = datos[s.id];
          return (
            <View key={s.id}>
              <Text style={e.seccion} minPresenceAhead={50}>
                {s.titulo} ({total})
              </Text>
              {filas.length ? (
                <Tabla filas={filas} conMonto={s.id === "facturacion"} conCobro={s.id === "servicios"} />
              ) : (
                <Text style={e.muted}>Sin operaciones en el período.</Text>
              )}
              {total > maximo && (
                <Text style={[e.muted, { marginTop: 3 }]}>
                  Se muestran las primeras {maximo} de {total}. Usa la exportación CSV para el detalle completo.
                </Text>
              )}
            </View>
          );
        })}

        <View style={e.pie} fixed>
          <Text>{EMPRESA.nombre} · {EMPRESA.web}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

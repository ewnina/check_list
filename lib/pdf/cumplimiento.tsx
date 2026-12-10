import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DatosCumplimiento } from "@/lib/cumplimiento";
import { moneda } from "@/lib/fumi";
import { EMPRESA } from "./empresa";

const GRIS = "#6c757d";
const BORDE = "#b8bec4";

const e = StyleSheet.create({
  pagina: { padding: 28, paddingBottom: 38, fontSize: 8.5, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", alignItems: "center", marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: BORDE },
  logo: { width: 48, marginRight: 10 },
  titulo: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  muted: { color: GRIS },
  seccion: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 4 },
  fila: { flexDirection: "row", borderLeftWidth: 1, borderBottomWidth: 1, borderColor: BORDE },
  cab: { backgroundColor: "#60B0E0", color: "#203870", fontFamily: "Helvetica-Bold" },
  celda: { padding: 3, borderRightWidth: 1, borderColor: BORDE },
  derecha: { textAlign: "right" },
  pie: { position: "absolute", bottom: 14, left: 28, right: 28, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: GRIS },
});

type Col = { t: string; w: string; derecha?: boolean };

function Tabla({ cols, filas }: { cols: Col[]; filas: string[][] }) {
  return (
    <View>
      <View style={[e.fila, e.cab, { borderTopWidth: 1 }]} wrap={false}>
        {cols.map((c) => (
          <Text key={c.t} style={[e.celda, { width: c.w }, c.derecha ? e.derecha : {}]}>{c.t}</Text>
        ))}
      </View>
      {filas.map((fila, i) => (
        <View key={i} style={[e.fila, i % 2 === 1 ? { backgroundColor: "#f4f6f9" } : {}]} wrap={false}>
          {fila.map((v, j) => (
            <Text key={j} style={[e.celda, { width: cols[j].w }, cols[j].derecha ? e.derecha : {}]}>{v}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export type EncabezadoCumplimiento = { desde: string; hasta: string; cliente: string | null; tipo: string; generado: string };

export function CumplimientoPDF({
  datos,
  encabezado,
  logo,
  esAdmin,
  maximo,
}: {
  datos: DatosCumplimiento;
  encabezado: EncabezadoCumplimiento;
  logo: Buffer | null;
  esAdmin: boolean;
  maximo: number;
}) {
  const periodo = `${encabezado.desde || "inicio"} al ${encabezado.hasta || "hoy"}`;

  const colsResumen: Col[] = esAdmin
    ? [
        { t: "Cliente", w: "17%" }, { t: "Tipo", w: "7%" }, { t: "Prog.", w: "6%", derecha: true }, { t: "Real.", w: "6%", derecha: true },
        { t: "Canc.", w: "6%", derecha: true }, { t: "Cumpl.", w: "7%", derecha: true }, { t: "Eval.", w: "6%", derecha: true },
        { t: "Hallazgos", w: "8%", derecha: true }, { t: "Sin doc.", w: "8%", derecha: true }, { t: "Por fact.", w: "8%", derecha: true },
        { t: "Pendiente est.", w: "11%", derecha: true }, { t: "Contratos", w: "10%" },
      ]
    : [
        { t: "Cliente", w: "20%" }, { t: "Tipo", w: "8%" }, { t: "Prog.", w: "7%", derecha: true }, { t: "Real.", w: "7%", derecha: true },
        { t: "Canc.", w: "7%", derecha: true }, { t: "Cumpl.", w: "8%", derecha: true }, { t: "Eval.", w: "7%", derecha: true },
        { t: "Hallazgos", w: "9%", derecha: true }, { t: "Sin doc.", w: "8%", derecha: true }, { t: "Por fact.", w: "9%", derecha: true },
        { t: "Contratos", w: "10%" },
      ];
  const filasResumen = datos.resumen.map((r) => [
    r.cliente, r.tipo, String(r.programadas), String(r.realizadas), String(r.canceladas),
    r.cumplimiento === null ? "—" : `${r.cumplimiento} %`, String(r.evaluaciones), String(r.hallazgos),
    String(r.sinDocumentar), String(r.porFacturar), ...(esAdmin ? [r.pendiente === null ? "—" : moneda(r.pendiente)] : []), r.contratos,
  ]);

  const colsEval: Col[] = [
    { t: "Fecha", w: "8%" }, { t: "Cliente", w: "17%" }, { t: "Sede", w: "13%" }, { t: "Team líder", w: "12%" },
    { t: "Estado", w: "9%" }, { t: "Ítems No", w: "7%", derecha: true }, { t: "Observaciones", w: "34%" },
  ];
  const filasEval = datos.evaluaciones.filas.map((x) => [
    x.fecha, x.cliente, x.sede, x.teamLider, x.completada ? "Completada" : "En curso", String(x.itemsNo), x.observaciones,
  ]);

  const colsVis: Col[] = [
    { t: "Fecha", w: "8%" }, { t: "Turno", w: "6%" }, { t: "Cliente", w: "16%" }, { t: "Sede", w: "12%" },
    { t: "Condición", w: "10%" }, { t: "Estado", w: "10%" }, { t: "Personal", w: "20%" }, { t: "Hall.", w: "6%", derecha: true }, { t: "Cobro", w: "12%" },
  ];
  const filasVis = datos.visitas.filas.map((x) => [
    x.fecha, x.turno, x.cliente, x.sede, x.condicion, x.estado, x.personal, String(x.hallazgos), x.cobro,
  ]);

  const nota = (total: number) =>
    total > maximo ? (
      <Text style={[e.muted, { marginTop: 3 }]}>Se muestran las primeras {maximo} de {total}. Usa la exportación CSV para el detalle completo.</Text>
    ) : null;

  return (
    <Document title="Cumplimiento por tipo de cliente" author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={e.pagina}>
        <View style={e.encabezado}>
          {logo && <Image src={logo} style={e.logo} />}
          <View>
            <Text style={e.titulo}>Cumplimiento por tipo de cliente</Text>
            <Text style={e.muted}>
              Período: {periodo} · Tipo de cliente: {encabezado.tipo} · Cliente: {encabezado.cliente ?? "Todos"} · Generado: {encabezado.generado}
            </Text>
          </View>
        </View>

        <Text style={e.seccion} minPresenceAhead={50}>Resumen por cliente ({datos.resumen.length})</Text>
        {filasResumen.length ? <Tabla cols={colsResumen} filas={filasResumen} /> : <Text style={e.muted}>Sin datos en el período.</Text>}
        <Text style={[e.muted, { marginTop: 3 }]}>
          Programadas: visitas agendadas sin las canceladas. Cumplimiento: realizadas entre programadas.
          {esAdmin ? " Pendiente estimado sin ITBIS, según la modalidad del contrato." : ""}
        </Text>

        <Text style={e.seccion} minPresenceAhead={50}>Detalle de evaluaciones ({datos.evaluaciones.total})</Text>
        {filasEval.length ? <Tabla cols={colsEval} filas={filasEval} /> : <Text style={e.muted}>Sin evaluaciones en el período.</Text>}
        {nota(datos.evaluaciones.total)}

        <Text style={e.seccion} minPresenceAhead={50}>Detalle de servicios y visitas ({datos.visitas.total})</Text>
        {filasVis.length ? <Tabla cols={colsVis} filas={filasVis} /> : <Text style={e.muted}>Sin visitas en el período.</Text>}
        {nota(datos.visitas.total)}

        <View style={e.pie} fixed>
          <Text>{EMPRESA.nombre} · {EMPRESA.web}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { fechaCorta } from "@/lib/fumi";
import type { FilaReporte, ReporteChecklist } from "@/lib/reporte-checklist";
import { EMPRESA } from "./empresa";

const GRIS = "#6c757d";
const BORDE = "#b8bec4";
const AZUL = "#007bff";

const e = StyleSheet.create({
  pagina: { padding: 26, paddingBottom: 40, fontSize: 8, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", alignItems: "center", marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: BORDE },
  logo: { width: 52, marginRight: 10 },
  empresa: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  titulo: { fontSize: 13, fontFamily: "Helvetica-Bold", color: AZUL, marginTop: 3 },
  muted: { color: GRIS },
  dato: { flexDirection: "row", marginBottom: 2 },
  datoEt: { width: 150, fontFamily: "Helvetica-Bold" },
  datoVal: { flex: 1 },
  seccion: { fontSize: 10, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 4 },
  fila: { flexDirection: "row", borderLeftWidth: 1, borderBottomWidth: 1, borderColor: BORDE },
  cab: { backgroundColor: "#60B0E0", color: "#203870", fontFamily: "Helvetica-Bold" },
  celda: { padding: 3, borderRightWidth: 1, borderColor: BORDE },
  fotos: { flexDirection: "row", flexWrap: "wrap", gap: 2 },
  foto: { width: 52, height: 40, objectFit: "cover" },
  pie: { position: "absolute", bottom: 14, left: 26, right: 26, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: GRIS },
});

const COLS = [
  { t: "#", w: "8%" },
  { t: "Sede / Área observada", w: "16%" },
  { t: "Fecha check list", w: "7%" },
  { t: "Observaciones", w: "17%" },
  { t: "Recomendaciones", w: "17%" },
  { t: "Supervisor técnico", w: "9%" },
  { t: "Personal receptor del servicio", w: "9%" },
  { t: "Evidencia", w: "17%" },
];

export type DatosReporteChecklistPDF = {
  reporte: ReporteChecklist;
  filas: FilaReporte[];
  /** Fotos ya descargadas, por ruta de Storage. */
  imagenes: Map<string, Buffer>;
  /** Filas que quedaron fuera del PDF por el tope. */
  omitidas: number;
};

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={e.dato}>
      <Text style={e.datoEt}>{etiqueta}:</Text>
      <Text style={e.datoVal}>{valor}</Text>
    </View>
  );
}

const lista = (v: string[]) => (v.length ? v.join(", ") : "—");

export function ReporteChecklistPDF({ datos, logo }: { datos: DatosReporteChecklistPDF; logo: Buffer | null }) {
  const { reporte: r, filas, imagenes, omitidas } = datos;
  return (
    <Document title={`Resumen de check list #${r.id}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={e.pagina}>
        <View style={e.encabezado}>
          {logo && <Image src={logo} style={e.logo} />}
          <View>
            <Text style={e.empresa}>AGB CORPORATION SECURITY & SOLUTIONS (CLEANERFUMI)</Text>
            <Text style={e.titulo}>REPORTE DE VISITA CONTROL DE PLAGAS</Text>
          </View>
        </View>

        <Dato etiqueta="Cliente" valor={r.cliente} />
        <Dato etiqueta="Departamento" valor={r.departamento || "—"} />
        <Dato etiqueta="Personal receptor del servicio" valor={lista(r.receptores)} />
        <Dato etiqueta="Supervisores técnicos" valor={lista(r.supervisores)} />
        <Dato etiqueta="Técnicos aplicadores" valor={lista(r.aplicadores)} />
        <Dato etiqueta="Rango de fechas" valor={`${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}`} />
        <Dato etiqueta="Ubicación" valor={r.ubicacion} />

        <Text style={e.seccion}>Informe de check list</Text>
        <View style={[e.fila, e.cab]} fixed>
          {COLS.map((c) => (
            <Text key={c.t} style={[e.celda, { width: c.w }]}>
              {c.t}
            </Text>
          ))}
        </View>
        {filas.map((f, i) => {
          const fotos = f.fotos.map((ruta) => imagenes.get(ruta)).filter((b): b is Buffer => !!b);
          return (
            <View key={`${f.inspeccionId}-${i}`} style={e.fila} wrap={false}>
              <Text style={[e.celda, { width: COLS[0].w }]}>{f.numero}</Text>
              <Text style={[e.celda, { width: COLS[1].w }]}>
                {f.sede}
                {"\n"}
                <Text style={e.muted}>{f.area}</Text>
              </Text>
              <Text style={[e.celda, { width: COLS[2].w }]}>{f.fecha}</Text>
              <Text style={[e.celda, { width: COLS[3].w }]}>{f.observaciones || "—"}</Text>
              <Text style={[e.celda, { width: COLS[4].w }]}>{f.recomendaciones || "—"}</Text>
              <Text style={[e.celda, { width: COLS[5].w }]}>{f.supervisor}</Text>
              <Text style={[e.celda, { width: COLS[6].w }]}>{f.receptor}</Text>
              <View style={[e.celda, { width: COLS[7].w }]}>
                {fotos.length ? (
                  <View style={e.fotos}>
                    {fotos.map((b, n) => (
                      // eslint-disable-next-line jsx-a11y/alt-text
                      <Image key={n} src={b} style={e.foto} />
                    ))}
                  </View>
                ) : (
                  <Text>{f.fotos.length ? `${f.fotos.length} foto(s) no incluida(s)` : "—"}</Text>
                )}
              </View>
            </View>
          );
        })}
        {!filas.length && <Text style={{ marginTop: 6 }}>No hay check list finalizados con observaciones o recomendaciones en el rango.</Text>}
        {omitidas > 0 && (
          <Text style={[e.muted, { marginTop: 6 }]}>
            Se omitieron {omitidas} filas por el límite del PDF. Consulta el reporte completo en pantalla o reduce las sedes o fechas.
          </Text>
        )}
        {r.truncado && <Text style={[e.muted, { marginTop: 6 }]}>El rango tiene más de 500 check list: solo se incluyen los primeros 500.</Text>}

        <View style={e.pie} fixed>
          <Text>
            {EMPRESA.nombre} · Resumen de check list #{r.id}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

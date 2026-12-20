import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { fechaCorta } from "@/lib/fumi";
import { textoPlan } from "@/lib/plan-accion";
import { EMPRESA } from "./empresa";

const GRIS = "#6c757d";
const BORDE = "#b8bec4";

const e = StyleSheet.create({
  pagina: { padding: 28, fontSize: 8.5, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", alignItems: "center", marginBottom: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: BORDE },
  logo: { width: 52, marginRight: 10 },
  titulo: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  muted: { color: GRIS },
  seccion: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 5 },
  dato: { flexDirection: "row", marginBottom: 2 },
  datoEt: { width: 150, fontFamily: "Helvetica-Bold" },
  datoVal: { flex: 1 },
  fila: { flexDirection: "row", borderLeftWidth: 1, borderBottomWidth: 1, borderColor: BORDE },
  cab: { backgroundColor: "#eef1f5", fontFamily: "Helvetica-Bold" },
  celda: { padding: 3, borderRightWidth: 1, borderColor: BORDE },
  galeria: { width: 110, height: 110, margin: 2, objectFit: "cover" },
  firma: { height: 50, alignSelf: "flex-start", marginTop: 4, borderWidth: 1, borderColor: BORDE },
  pie: { position: "absolute", bottom: 14, left: 28, right: 28, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: GRIS },
});

const COLS = [
  { t: "No.", w: "4%" },
  { t: "Área observada", w: "14%" },
  { t: "Hallazgos detectados durante visita técnica", w: "28%" },
  { t: "Recomendaciones técnicas inmediatas", w: "22%" },
  { t: "Status plan de acción - Fecha", w: "12%" },
  { t: "Responsable", w: "10%" },
  { t: "Observaciones", w: "10%" },
];

export type DatosReporte = {
  s: any;
  personal: any[];
  visitas: any[];
  nombres: Map<string, string>;
  imagenes: Map<string, Buffer>;
};

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={e.dato}>
      <Text style={e.datoEt}>{etiqueta}:</Text>
      <Text style={e.datoVal}>{valor}</Text>
    </View>
  );
}

export function ReportePDF({ datos, logo }: { datos: DatosReporte; logo: Buffer | null }) {
  const { s, personal, visitas, nombres, imagenes } = datos;
  const cliente = (s as any).clientes;
  const sede = s.sedes;

  const personas = (funcion: string) =>
    personal
      .filter((p) => p.funcion === funcion)
      .map((p) => nombres.get(p.perfil_id) ?? "—")
      .join(", ") || "—";

  const aplicaciones = visitas.flatMap((v) => (v.aplicaciones ?? []).map((a: any) => ({ v, a })));
  const fotosPorVisita = visitas
    .map((v, n) => ({
      v,
      n,
      fotos: (v.hallazgos ?? []).flatMap((h: any) => (h.hallazgo_fotos ?? []).filter((f: any) => imagenes.get(f.storage_path))),
    }))
    .filter((x) => x.fotos.length > 0);
  const firma = s.receptor_firma_url ? imagenes.get(s.receptor_firma_url) : null;

  return (
    <Document title={`Reporte de visita - Servicio ${s.id}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={e.pagina}>
        <View style={e.encabezado}>
          {logo && <Image src={logo} style={e.logo} />}
          <View>
            <Text style={e.titulo}>REPORTE DE VISITA CONTROL DE PLAGAS</Text>
            <Text style={e.muted}>Servicio #{s.id}</Text>
          </View>
        </View>

        <Text style={[e.seccion, { marginTop: 0 }]}>Información general</Text>
        <Dato etiqueta="Cliente" valor={cliente?.nombre ?? "—"} />
        <Dato etiqueta="Sucursal" valor={sede?.nombre ?? "—"} />
        <Dato etiqueta="Personal receptor del servicio" valor={s.receptor_nombre ?? "—"} />
        <Dato etiqueta="Supervisores técnicos operativos" valor={personas("supervisor")} />
        <Dato etiqueta="Técnico aplicador" valor={personas("aplicador")} />
        <Dato etiqueta="Fecha del servicio" valor={visitas.length ? visitas.map((v) => fechaCorta(v.fecha)).join(" · ") : "—"} />
        <Dato etiqueta="Frecuencia" valor={s.frecuencia ?? "—"} />
        <Dato etiqueta="Ubicación" valor={sede?.direccion ?? cliente?.direccion ?? "—"} />

        {visitas.map((v, n) => (
          <View key={v.id}>
            <Text style={e.seccion}>
              Informe visita {n + 1} · {fechaCorta(v.fecha)}
            </Text>
            <View style={[e.fila, e.cab, { borderTopWidth: 1 }]}>
              {COLS.map((c) => (
                <Text key={c.t} style={[e.celda, { width: c.w }]}>{c.t}</Text>
              ))}
            </View>
            {(v.hallazgos ?? []).map((h: any, i: number) => (
              <View key={h.id} style={e.fila} wrap={false}>
                <Text style={[e.celda, { width: COLS[0].w }]}>{i + 1}</Text>
                <Text style={[e.celda, { width: COLS[1].w }]}>{h.areas?.nombre ?? "—"}</Text>
                <Text style={[e.celda, { width: COLS[2].w }]}>{h.hallazgo}</Text>
                <Text style={[e.celda, { width: COLS[3].w }]}>{h.recomendacion ?? "—"}</Text>
                <Text style={[e.celda, { width: COLS[4].w }]}>{textoPlan(h)}</Text>
                <Text style={[e.celda, { width: COLS[5].w }]}>{h.plan_responsable ?? "—"}</Text>
                <Text style={[e.celda, { width: COLS[6].w }]}>{h.plan_observaciones ?? "—"}</Text>
              </View>
            ))}
            {!v.hallazgos?.length && (
              <View style={e.fila}>
                <Text style={[e.celda, { width: "100%", textAlign: "center", color: GRIS }]}>
                  No se registraron hallazgos en esta visita.
                </Text>
              </View>
            )}
          </View>
        ))}

        {fotosPorVisita.length > 0 && (
          <>
            <Text style={e.seccion}>Fotos día de la fumigación</Text>
            {fotosPorVisita.map(({ v, n, fotos }) => (
              <View key={v.id}>
                <Text style={[e.muted, { marginTop: 4 }]}>
                  Visita {n + 1} · {fechaCorta(v.fecha)}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  {fotos.map((f: any) => (
                    <Image key={f.id} src={imagenes.get(f.storage_path)!} style={e.galeria} />
                  ))}
                </View>
              </View>
            ))}
          </>
        )}

        {aplicaciones.length > 0 && (
          <>
            <Text style={e.seccion}>Productos aplicados</Text>
            <View style={[e.fila, e.cab, { borderTopWidth: 1 }]}>
              {["Fecha", "Producto", "Ingrediente activo", "Dosis", "Plaga objetivo", "Método", "Área"].map((t) => (
                <Text key={t} style={[e.celda, { width: "14.28%" }]}>{t}</Text>
              ))}
            </View>
            {aplicaciones.map(({ v, a }) => (
              <View key={a.id} style={e.fila} wrap={false}>
                {[
                  fechaCorta(v.fecha),
                  a.producto,
                  a.ingrediente_activo ?? "—",
                  a.dosis ?? "—",
                  a.plaga_objetivo ?? "—",
                  a.metodo ?? "—",
                  a.areas?.nombre ?? "—",
                ].map((t, i) => (
                  <Text key={i} style={[e.celda, { width: "14.28%" }]}>{t}</Text>
                ))}
              </View>
            ))}
          </>
        )}

        <View wrap={false}>
          <Text style={e.seccion}>Conformidad del receptor del servicio</Text>
          {firma && <Image src={firma} style={e.firma} />}
          <Text style={{ marginTop: 3 }}>{s.receptor_nombre ?? "—"}</Text>
        </View>

        <View style={e.pie} fixed>
          <Text>{EMPRESA.nombre} · {EMPRESA.web}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

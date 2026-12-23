import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { EMPRESA } from "./empresa";

const AZUL = "#007bff";
const GRIS = "#6c757d";
const BORDE = "#dee2e6";

const e = StyleSheet.create({
  pagina: { padding: 36, paddingBottom: 54, fontSize: 9.5, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  logo: { width: 62, marginRight: 12 },
  empresa: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  titulo: { fontSize: 13, fontFamily: "Helvetica-Bold", color: AZUL, marginTop: 3 },
  datos: { flexDirection: "row", flexWrap: "wrap", borderWidth: 1, borderColor: BORDE, borderRadius: 3, padding: 8, marginBottom: 12 },
  dato: { width: "50%", marginBottom: 4 },
  etiqueta: { fontSize: 7.5, color: GRIS, textTransform: "uppercase" },
  areaTitulo: { flexDirection: "row", justifyContent: "space-between", backgroundColor: "#60B0E0", color: "#203870", padding: 5, fontFamily: "Helvetica-Bold" },
  noAplica: { fontSize: 8, fontFamily: "Helvetica-Bold" },
  fila: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: BORDE, minHeight: 18 },
  filaCab: { backgroundColor: "#f4f6f9", fontFamily: "Helvetica-Bold" },
  cItem: { width: "28%", padding: 4 },
  cMarca: { width: "8%", padding: 4, textAlign: "center" },
  cObs: { width: "28%", padding: 4 },
  cRec: { width: "28%", padding: 4 },
  area: { marginBottom: 10 },
  fotos: { flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 4, borderBottomWidth: 1, borderBottomColor: BORDE },
  foto: { width: 84, height: 63, objectFit: "cover" },
  firmas: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
  firma: { width: "47%", alignItems: "center" },
  firmaImg: { height: 60, objectFit: "contain", marginBottom: 2 },
  firmaLinea: { width: "100%", borderTopWidth: 1, borderTopColor: "#212529", paddingTop: 3, alignItems: "center" },
  pie: { position: "absolute", bottom: 24, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: GRIS },
});

export type DatosInspeccionPDF = {
  numero: string;
  lugar: string;
  teamLider: string;
  fecha: string;
  hora: string;
  areas: {
    nombre: string;
    noAplica: boolean;
    items: { item: string; resultado: "ok" | "no" | null; observaciones: string | null; recomendaciones: string | null; fotos: Buffer[] }[];
  }[];
  realizo: { nombre: string; fecha: string; firma: Buffer | null };
  recibio: { nombre: string; fecha: string; firma: Buffer | null };
};

function Firma({ titulo, f }: { titulo: string; f: DatosInspeccionPDF["realizo"] }) {
  return (
    <View style={e.firma} wrap={false}>
      {f.firma ? <Image src={f.firma} style={e.firmaImg} /> : <View style={e.firmaImg} />}
      <View style={e.firmaLinea}>
        <Text style={{ fontFamily: "Helvetica-Bold" }}>{titulo}</Text>
        <Text>{f.nombre}</Text>
        <Text style={{ color: GRIS, fontSize: 8 }}>{f.fecha}</Text>
      </View>
    </View>
  );
}

export function InspeccionPDF({ datos, logo }: { datos: DatosInspeccionPDF; logo: Buffer | null }) {
  return (
    <Document title={`Check list ${datos.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" style={e.pagina}>
        <View style={e.encabezado}>
          {logo && <Image src={logo} style={e.logo} />}
          <View>
            <Text style={e.empresa}>AGB CORPORATION SECURITY & SOLUTIONS (CLEANERFUMI)</Text>
            <Text style={e.titulo}>CHECK LIST INSPECCIÓN DE CONTROL DE PLAGAS</Text>
          </View>
        </View>

        <View style={e.datos}>
          <View style={e.dato}>
            <Text style={e.etiqueta}>Lugar</Text>
            <Text>{datos.lugar}</Text>
          </View>
          <View style={e.dato}>
            <Text style={e.etiqueta}>Team Líder</Text>
            <Text>{datos.teamLider}</Text>
          </View>
          <View style={e.dato}>
            <Text style={e.etiqueta}>Fecha</Text>
            <Text>{datos.fecha}</Text>
          </View>
          <View style={e.dato}>
            <Text style={e.etiqueta}>Hora</Text>
            <Text>{datos.hora}</Text>
          </View>
        </View>

        {datos.areas.map((a) => (
          <View key={a.nombre} style={e.area}>
            <View style={e.areaTitulo} wrap={false}>
              <Text>{a.nombre.toUpperCase()}</Text>
              {a.noAplica && <Text style={e.noAplica}>NO APLICA</Text>}
            </View>
            {!a.noAplica && (
              <>
                <View style={[e.fila, e.filaCab]} wrap={false}>
                  <Text style={e.cItem}>Item</Text>
                  <Text style={e.cMarca}>Ok</Text>
                  <Text style={e.cMarca}>No</Text>
                  <Text style={e.cObs}>Observaciones</Text>
                  <Text style={e.cRec}>Recomendaciones</Text>
                </View>
                {a.items.map((i) => (
                  <View key={i.item} wrap={false}>
                    <View style={e.fila}>
                      <Text style={e.cItem}>{i.item}</Text>
                      <Text style={[e.cMarca, { fontFamily: "Helvetica-Bold", color: "#28a745" }]}>{i.resultado === "ok" ? "X" : ""}</Text>
                      <Text style={[e.cMarca, { fontFamily: "Helvetica-Bold", color: "#dc3545" }]}>{i.resultado === "no" ? "X" : ""}</Text>
                      <Text style={e.cObs}>{i.observaciones ?? ""}</Text>
                      <Text style={e.cRec}>{i.recomendaciones ?? ""}</Text>
                    </View>
                    {i.fotos.length > 0 && (
                      <View style={e.fotos}>
                        {i.fotos.map((f, n) => (
                          // eslint-disable-next-line jsx-a11y/alt-text
                          <Image key={n} src={f} style={e.foto} />
                        ))}
                      </View>
                    )}
                  </View>
                ))}
              </>
            )}
          </View>
        ))}

        <View style={e.firmas} wrap={false}>
          <Firma titulo="Realizó" f={datos.realizo} />
          <Firma titulo="Recibió conforme" f={datos.recibio} />
        </View>

        <View style={e.pie} fixed>
          <Text>{datos.numero}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

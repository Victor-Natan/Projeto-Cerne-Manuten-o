"use client";

const targetPhotoBytes = 800 * 1024;
const maxOriginalPhotoBytes = 20 * 1024 * 1024;
const maxImageDimension = 1600;

export async function compressPhoto(source: File): Promise<File> {
  if (!source.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem.");
  }
  if (source.size > maxOriginalPhotoBytes) {
    throw new Error("A foto original não pode ultrapassar 20 MB.");
  }

  const bitmap = await createImageBitmap(source);
  try {
    const scale = Math.min(
      1,
      maxImageDimension / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Não foi possível preparar a foto neste navegador.");
    }

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );

      if (blob && blob.size <= targetPhotoBytes) {
        return new File([blob], "resultado.jpg", {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
      }
    }

    throw new Error(
      "Não foi possível reduzir a foto abaixo de 800 KB. Escolha outra imagem.",
    );
  } finally {
    bitmap.close();
  }
}

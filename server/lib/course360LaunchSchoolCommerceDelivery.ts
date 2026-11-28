export function course360LaunchSchoolCommercePublicProduct(product: any) {
  if (!product) return product;
  const { fileUrl: _fileUrl, fileKey: _fileKey, ...metadata } = product;
  return metadata;
}
export function course360LaunchSchoolCommerceProtectedFiles(files: any[], preview = false) {
  return files.map(file => {
    const { fileKey: _fileKey, fileUrl: _fileUrl, ...metadata } = file;
    return { ...metadata, fileUrl: `/api/download/file/${file.id}${preview ? "?preview=1" : ""}` };
  });
}

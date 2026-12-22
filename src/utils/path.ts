const getFileName = (path: string) => {
  return path.split('/').pop();
};

// "Notes.app" reads as "Notes", while "whatsapp" and "my-app" stay whole.
const getDisplayName = (path: string) =>
  getFileName(path).replace(/\.app$/, '');

const getTruncatedFilePath = (path: string) => {
  const pathArray = path.split('/');
  const fileName = pathArray.pop();
  const fileDir = pathArray.pop();
  const fileParentDir = pathArray.pop();
  return `${fileParentDir}/${fileDir}/${fileName}`;
};

export { getDisplayName, getTruncatedFilePath };

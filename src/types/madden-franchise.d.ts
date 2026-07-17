// madden-franchise ships no type declarations. It's an external, dynamically
// shaped library (tables/records are schema-driven), so `any` is the honest type
// at this boundary; the franchise-source adapter narrows it into typed Row[].
declare module "madden-franchise" {
  const Franchise: any;
  export default Franchise;
}

export interface Team { teamIndex: number; name: string; }
export interface Player {
  row: number; firstName: string; lastName: string; position: string;
  overall: number; schoolYear: "Freshman" | "Sophomore" | "Junior" | "Senior";
  redshirt: "Eligible" | "Previous"; dev: "Normal" | "College_Impact" | "College_Star";
}

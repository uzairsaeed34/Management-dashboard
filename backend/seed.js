require("dotenv").config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

const seed = async () => {
  try {
    // Clear existing
    await prisma.timeLog.deleteMany();
    await prisma.tag.deleteMany();
    await prisma.task.deleteMany();
    await prisma.supportLog.deleteMany();
    await prisma.vendor.deleteMany();
    await prisma.project.deleteMany();
    await prisma.user.deleteMany();
    
    console.log("Cleared all tables");

    // Hashes
    const saltAdmin = await bcrypt.genSalt(12);
    const adminPassword = await bcrypt.hash("admin123", saltAdmin);
    
    const saltPe = await bcrypt.genSalt(12);
    const pePassword = await bcrypt.hash("pe123", saltPe);

    // Create admin
    const admin = await prisma.user.create({
      data: { name: "Team Lead Admin", email: "admin@pe.com", password: adminPassword, role: "admin" }
    });

    // Create PEs
    const peNames = ["Alice Rahman", "Bob Chen", "Sara Khan", "David Park"];
    let pes = [];
    for (const name of peNames) {
      const pe = await prisma.user.create({
        data: { name, email: `${name.split(" ")[0].toLowerCase()}@pe.com`, password: pePassword, role: "pe" }
      });
      pes.push(pe);
    }

    // Create projects
    const proj1 = await prisma.project.create({
      data: { 
        name: "Vendor Automation Q1", 
        clientName: "TechCorp Inc", 
        description: "Automate prompt creation for 200 vendors", 
        status: "active", 
        initialScope: 200, 
        additionalScope: 30, 
        completedScope: 145, 
        color: "#3d5aff", 
        createdById: admin.id, 
        assignedPEs: { connect: [{ id: pes[0].id }, { id: pes[1].id }] } 
      }
    });

    const proj2 = await prisma.project.create({
      data: { 
        name: "Support Portal Upgrade", 
        clientName: "MegaRetail Ltd", 
        description: "Maintenance and enhancement of support prompts", 
        status: "active", 
        initialScope: 50, 
        completedScope: 20, 
        color: "#06d6a0", 
        createdById: admin.id, 
        assignedPEs: { connect: [{ id: pes[1].id }, { id: pes[2].id }] } 
      }
    });

    const proj3 = await prisma.project.create({
      data: { 
        name: "Legacy Migration", 
        clientName: "FinanceGroup", 
        description: "Migrate legacy PE work to new system", 
        status: "on_hold", 
        initialScope: 100, 
        completedScope: 10, 
        color: "#ffd166", 
        createdById: admin.id, 
        assignedPEs: { connect: [{ id: pes[3].id }] } 
      }
    });

    const projects = [proj1, proj2, proj3];

    // Create tasks
    const taskTypes = ["new_pe_work", "manual_validation", "support", "vendor_creation", "testing", "debugging"];
    const priorities = ["high", "medium", "low"];
    const statuses = ["pending", "in_progress", "completed"];

    const taskTitles = ["Build prompt template", "Validate vendor data", "Fix output formatting", "Create test cases", "Review PE output", "Debug edge case", "Update documentation", "Enhance prompt logic"];

    for (let i = 0; i < 20; i++) {
        await prisma.task.create({
            data: {
                title: `Task ${i + 1}: ${taskTitles[i % 8]}`,
                projectId: projects[i % 3].id,
                assignedToId: pes[i % 4].id,
                createdById: admin.id,
                taskType: taskTypes[i % taskTypes.length],
                priority: priorities[i % 3],
                status: statuses[i % 3],
                estimatedTime: (i + 1) * 30,
                actualTime: i % 3 === 2 ? (i + 1) * 25 : 0,
                dueDate: new Date(Date.now() + (i - 5) * 24 * 60 * 60 * 1000),
                position: i,
            }
        });
    }

    // Create vendors
    for (let i = 0; i < 15; i++) {
      await prisma.vendor.create({
        data: {
          vendorName: `Vendor ${String.fromCharCode(65 + i)} Corp`,
          projectId: projects[0].id,
          promptCreated: i < 10,
          createdById: pes[i % 4].id,
          status: i < 10 ? "completed" : "pending",
        }
      });
    }

    console.log("\n✅ Seed complete!");
    console.log("Admin: admin@pe.com / admin123");
    console.log("PE:    alice@pe.com / pe123");
    
  } catch (error) {
    console.error("Error seeding data:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
};

seed();

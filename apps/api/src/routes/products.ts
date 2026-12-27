import { Router } from "express";
import { z } from "zod";
import { optionalText, positiveNumber, requiredText } from "../lib/fields";
import { route } from "../lib/http";
import { prisma } from "../lib/prisma";
import { atTerminalOf } from "../lib/transferRecords";
import { CAN_MANAGE } from "../lib/transferRules";
import { authenticate, AuthRequest, requireRole } from "../middleware/auth";

const router = Router();

router.use(authenticate);

const NAME_AND_CODE = "Enter a name and a code.";
const Product = z.object({
  name: requiredText(NAME_AND_CODE),
  code: requiredText(NAME_AND_CODE),
  color: z.string().optional(),
  density: positiveNumber("a density").nullish(),
  flashPoint: z.number().nullish(),
  maxTemp: z.number().nullish(),
  minTemp: z.number().nullish(),
  vocRegulated: z.boolean().optional(),
  hazardClass: optionalText,
});
const NewProduct = Product.extend({ terminalId: z.string().optional() });

// GET /products — List all products
router.get("/", async (req: AuthRequest, res) => {
  try {
    const products = await prisma.product.findMany({
      where: atTerminalOf(req.user!),
      include: {
        _count: { select: { tankProducts: true } },
      },
      orderBy: { name: "asc" },
    });
    res.json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// GET /products/:id — Get single product
router.get("/:id", async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: {
        tankProducts: {
          include: { tank: true },
        },
      },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  } catch (error) {
    console.error("Error fetching product:", error);
    res.status(500).json({ error: "Failed to fetch product" });
  }
});

// POST /products — Create product
router.post(
  "/",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const { color, terminalId, ...fields } = NewProduct.parse(req.body);
    const product = await prisma.product.create({
      data: { ...fields, color: color || "#3B82F6", terminalId: terminalId ?? req.user!.terminalId! },
    });
    res.status(201).json(product);
  })
);

// PATCH /products/:id — Update product
router.patch(
  "/:id",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: Product.partial().parse(req.body),
    });
    res.json(product);
  })
);

// DELETE /products/:id — Delete product
router.delete("/:id", requireRole(...CAN_MANAGE), async (req, res) => {
  try {
    await prisma.product.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (error) {
    console.error("Error deleting product:", error);
    res.status(500).json({ error: "Failed to delete product" });
  }
});

export { router as productRouter };

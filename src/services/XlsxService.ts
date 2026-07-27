import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import ExcelJS from 'exceljs';

import type { OrderData } from '../models/OrderData';

export class XlsxService {
  public async createReport(orderData: OrderData, outputPath: string): Promise<string> {
    await mkdir(dirname(outputPath), { recursive: true });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SauceDemo Playwright Test';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Order Report', {
      views: [{ state: 'frozen', ySplit: 3 }],
    });

    worksheet.mergeCells('A1:C1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'SauceDemo - итоговый отчёт по заказу';
    titleCell.font = { bold: true, size: 16 };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(1).height = 26;

    worksheet.mergeCells('A3:C3');
    const productsTitleCell = worksheet.getCell('A3');
    productsTitleCell.value = 'Товары';
    productsTitleCell.font = { bold: true, size: 12 };

    worksheet.addTable({
      name: 'ProductsTable',
      ref: 'A4',
      headerRow: true,
      style: {
        theme: 'TableStyleMedium2',
        showRowStripes: true,
      },
      columns: [
        { name: 'Наименование', filterButton: true },
        { name: 'Описание', filterButton: false },
        { name: 'Цена', filterButton: false },
      ],
      rows: orderData.products.map((product) => [
        product.name,
        product.description,
        product.price,
      ]),
    });

    const firstProductRow = 5;
    const lastProductRow = firstProductRow + orderData.products.length - 1;

    if (lastProductRow >= firstProductRow) {
      worksheet.getColumn('C').numFmt = '$0.00';
    }

    const orderBlockTitleRow = Math.max(lastProductRow + 3, 8);
    worksheet.mergeCells(`A${orderBlockTitleRow}:C${orderBlockTitleRow}`);

    const orderBlockTitleCell = worksheet.getCell(`A${orderBlockTitleRow}`);
    orderBlockTitleCell.value = 'Данные заказа';
    orderBlockTitleCell.font = { bold: true, size: 12 };

    const orderDetails = [
      ['Payment Information', orderData.paymentInformation],
      ['Shipping Information', orderData.shippingInformation],
      ['Tax', orderData.tax],
      ['Total', orderData.total],
    ];

    const orderDetailsStartRow = orderBlockTitleRow + 1;

    for (const [index, [label, value]] of orderDetails.entries()) {
      const row = worksheet.getRow(orderDetailsStartRow + index);
      row.values = [label, value];
      row.getCell(1).font = { bold: true };
    }

    worksheet.getCell(`B${orderDetailsStartRow + 2}`).numFmt = '$0.00';
    worksheet.getCell(`B${orderDetailsStartRow + 3}`).numFmt = '$0.00';

    worksheet.getColumn('A').width = 30;
    worksheet.getColumn('B').width = 60;
    worksheet.getColumn('C').width = 14;

    worksheet.getColumn('B').alignment = {
      vertical: 'top',
      wrapText: true,
    };
    worksheet.getColumn('C').alignment = {
      horizontal: 'right',
    };

    await workbook.xlsx.writeFile(outputPath);

    return outputPath;
  }
}
